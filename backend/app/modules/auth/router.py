from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.rate_limit import SlidingWindowRateLimiter
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    is_jti_revoked,
    revoke_jti,
    verify_password,
)
from app.models.domain import JobPreference
from app.models.system import AuditLog
from app.models.user import User, UserProfile
from app.modules.auth.dependencies import bearer_scheme, get_current_user

_auth_limiter = SlidingWindowRateLimiter(max_requests=10, window_seconds=60)
_failed_login_limiter = SlidingWindowRateLimiter(max_requests=5, window_seconds=300)
from app.modules.auth.schemas import (
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    TokenResponse,
    UserResponse,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    _auth_limiter.check(f"reg:{request.client.host if request.client else 'unknown'}")
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    user = User(
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        role="candidate",
    )
    db.add(user)
    db.flush()

    profile = UserProfile(user_id=user.id, full_name=payload.full_name)
    prefs = JobPreference(user_id=user.id)
    audit = AuditLog(
        actor_user_id=user.id,
        action="user.register",
        resource_type="user",
        resource_id=str(user.id),
    )
    db.add_all([profile, prefs, audit])
    db.commit()

    return TokenResponse(
        access_token=create_access_token(str(user.id), user.role),
        refresh_token=create_refresh_token(str(user.id), user.role),
    )


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    _auth_limiter.check(f"login_ip:{client_ip}")
    email_key = f"login_fail:{payload.email.lower()}"
    _failed_login_limiter.ensure_not_limited(email_key)
    user = (
        db.query(User)
        .filter(User.email == payload.email.lower(), User.deleted_at.is_(None))
        .first()
    )
    if not user or not verify_password(payload.password, user.password_hash):
        _failed_login_limiter.check(email_key)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="user.login",
            resource_type="user",
            resource_id=str(user.id),
        )
    )
    db.commit()

    return TokenResponse(
        access_token=create_access_token(str(user.id), user.role),
        refresh_token=create_refresh_token(str(user.id), user.role),
    )


@router.post("/refresh", response_model=TokenResponse)
def refresh_token(payload: RefreshRequest, db: Session = Depends(get_db)):
    decoded = decode_token(payload.refresh_token)
    if not decoded or decoded.get("type") != "refresh" or is_jti_revoked(decoded.get("jti")):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    user = db.query(User).filter(User.id == decoded["sub"], User.deleted_at.is_(None)).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")

    revoke_jti(decoded.get("jti"))
    return TokenResponse(
        access_token=create_access_token(str(user.id), user.role),
        refresh_token=create_refresh_token(str(user.id), user.role),
    )


@router.post("/logout")
def logout(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    current_user: User = Depends(get_current_user),
):
    if credentials:
        decoded = decode_token(credentials.credentials)
        if decoded:
            revoke_jti(decoded.get("jti"))
    return {"message": "Logged out successfully"}


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse(
        id=current_user.id,
        email=current_user.email,
        role=current_user.role,
        is_active=current_user.is_active,
        is_verified=current_user.is_verified,
        full_name=current_user.profile.full_name if current_user.profile else None,
    )

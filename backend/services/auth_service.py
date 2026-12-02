import base64
from datetime import datetime, timedelta, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
import hashlib
import hmac
import json
import re
import secrets
import smtplib
import time
from typing import Any

from backend.config import settings
from backend.database import db_session

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PBKDF2_ITERATIONS = 200_000


class AuthService:
    """Zero-cost email + password authentication with 6-digit OTP verification and 7-day HMAC tokens."""

    @staticmethod
    def _normalize_email(email: str) -> str:
        cleaned = (email or "").strip().lower()
        if not EMAIL_REGEX.match(cleaned):
            raise ValueError("Please enter a valid email address.")
        return cleaned

    @staticmethod
    def hash_password(password: str) -> str:
        if len(password or "") < 6:
            raise ValueError("Password must be at least 6 characters long.")
        salt = secrets.token_bytes(16)
        digest = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt,
            PBKDF2_ITERATIONS,
        )
        return f"{salt.hex()}${digest.hex()}"

    @staticmethod
    def verify_password(password: str, stored_hash: str) -> bool:
        try:
            salt_hex, digest_hex = stored_hash.split("$", 1)
            salt = bytes.fromhex(salt_hex)
            expected = bytes.fromhex(digest_hex)
        except ValueError:
            return False

        candidate = hashlib.pbkdf2_hmac(
            "sha256",
            (password or "").encode("utf-8"),
            salt,
            PBKDF2_ITERATIONS,
        )
        return hmac.compare_digest(candidate, expected)

    @staticmethod
    def _b64url_encode(raw: bytes) -> str:
        return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")

    @staticmethod
    def _b64url_decode(encoded: str) -> bytes:
        padding = "=" * (-len(encoded) % 4)
        return base64.urlsafe_b64decode(encoded + padding)

    def create_session_token(self, user_id: int, email: str, student_id: int) -> str:
        payload = {
            "uid": user_id,
            "email": email,
            "sid": student_id,
            "exp": int(time.time()) + settings.SESSION_TTL_SECONDS,
        }
        payload_b64 = self._b64url_encode(
            json.dumps(payload, separators=(",", ":")).encode("utf-8")
        )
        sig = hmac.new(
            settings.AUTH_SECRET_KEY.encode("utf-8"),
            payload_b64.encode("ascii"),
            hashlib.sha256,
        ).digest()
        sig_b64 = self._b64url_encode(sig)
        return f"{payload_b64}.{sig_b64}"

    def decode_session_token(self, token: str) -> dict[str, Any]:
        if not token or "." not in token:
            raise PermissionError("Invalid authentication token.")
        payload_b64, sig_b64 = token.split(".", 1)

        expected_sig = hmac.new(
            settings.AUTH_SECRET_KEY.encode("utf-8"),
            payload_b64.encode("ascii"),
            hashlib.sha256,
        ).digest()
        try:
            provided_sig = self._b64url_decode(sig_b64)
            if not hmac.compare_digest(expected_sig, provided_sig):
                raise PermissionError("Invalid token signature.")
            payload = json.loads(self._b64url_decode(payload_b64).decode("utf-8"))
        except PermissionError:
            raise
        except Exception as exc:
            raise PermissionError("Malformed authentication token.") from exc

        if int(payload.get("exp", 0)) < int(time.time()):
            raise PermissionError("Session has expired. Please sign in again.")
        return payload

    @staticmethod
    def _serialize_user(row: Any) -> dict[str, Any]:
        return {
            "id": int(row["id"]),
            "full_name": row["full_name"],
            "email": row["email"],
            "is_verified": bool(row["is_verified"]),
            "student_id": int(row["student_id"]),
            "created_at": row["created_at"],
        }

    def _deliver_otp_email(self, email: str, full_name: str, code: str) -> str | None:
        """Send 6-digit OTP via Gmail SMTP if configured; otherwise log & return demo_otp."""
        smtp_email = (settings.SMTP_EMAIL or "").strip()
        smtp_password = (settings.SMTP_APP_PASSWORD or "").strip()

        if smtp_email and smtp_password:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = f"{code} is your Cognita verification code"
            msg["From"] = f"Cognita Learning <{smtp_email}>"
            msg["To"] = email

            text_body = (
                f"Hi {full_name},\n\n"
                f"Your Cognita verification code is: {code}\n"
                f"This code expires in {settings.OTP_TTL_MINUTES} minutes.\n"
            )
            html_body = f"""
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#F9FAFB; padding:32px; color:#111827;">
              <div style="max-width:460px; margin:0 auto; background:#FFFFFF; border:1px solid #E5E7EB; border-radius:16px; padding:32px;">
                <p style="font-size:13px; font-weight:600; color:#1D4ED8; letter-spacing:0.04em; text-transform:uppercase; margin:0 0 8px;">Cognita</p>
                <h2 style="font-size:20px; font-weight:700; margin:0 0 12px; color:#111827;">Verify your email address</h2>
                <p style="font-size:14px; line-height:1.6; color:#4B5563; margin:0 0 24px;">
                  Hi {full_name}, enter the 6-digit verification code below to activate your Cognita workspace:
                </p>
                <div style="background:#EFF6FF; border:1px solid #DBEAFE; border-radius:12px; padding:18px; text-align:center; font-family:monospace; font-size:28px; font-weight:700; letter-spacing:8px; color:#1D4ED8;">
                  {code}
                </div>
                <p style="font-size:12px; color:#6B7280; margin:20px 0 0;">
                  This code expires in {settings.OTP_TTL_MINUTES} minutes.
                </p>
              </div>
            </div>
            """
            msg.attach(MIMEText(text_body, "plain"))
            msg.attach(MIMEText(html_body, "html"))

            try:
                with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
                    server.starttls()
                    server.login(smtp_email, smtp_password)
                    server.sendmail(smtp_email, [email], msg.as_string())
                print(f"[Cognita Auth] Sent verification email to {email} via SMTP.")
                return None
            except Exception as exc:
                print(
                    f"[Cognita Auth] SMTP send failed ({exc}); falling back to console/demo OTP: {code}"
                )
                return code

        print(f"[Cognita Auth] Demo Mode — Verification OTP for {email}: {code}")
        return code

    def _issue_otp(self, conn: Any, email: str, full_name: str) -> str | None:
        code = f"{secrets.randbelow(900000) + 100000}"
        expires_at = (
            datetime.now(timezone.utc) + timedelta(minutes=settings.OTP_TTL_MINUTES)
        ).isoformat()

        conn.execute(
            "UPDATE otp_codes SET used = 1 WHERE email = ? AND used = 0",
            (email,),
        )
        conn.execute(
            "INSERT INTO otp_codes (email, code, expires_at, used) VALUES (?, ?, ?, 0)",
            (email, code, expires_at),
        )
        return self._deliver_otp_email(email=email, full_name=full_name, code=code)

    def signup(self, full_name: str, email: str, password: str) -> dict[str, Any]:
        clean_name = (full_name or "").strip()
        if len(clean_name) < 2:
            raise ValueError("Please enter your full name (at least 2 characters).")
        clean_email = self._normalize_email(email)
        pw_hash = self.hash_password(password)

        with db_session() as conn:
            existing = conn.execute(
                "SELECT id, full_name, is_verified, student_id FROM users WHERE email = ?",
                (clean_email,),
            ).fetchone()

            if existing is not None:
                if bool(existing["is_verified"]):
                    raise ValueError(
                        "An account with this email already exists. Please sign in instead."
                    )
                conn.execute(
                    "UPDATE users SET full_name = ?, password_hash = ? WHERE id = ?",
                    (clean_name, pw_hash, existing["id"]),
                )
                conn.execute(
                    "UPDATE students SET name = ? WHERE id = ?",
                    (clean_name, existing["student_id"]),
                )
                demo_otp = self._issue_otp(conn, clean_email, clean_name)
            else:
                s_cur = conn.execute(
                    "INSERT INTO students (name) VALUES (?)",
                    (clean_name,),
                )
                student_id = int(s_cur.lastrowid)
                conn.execute(
                    """
                    INSERT INTO users (full_name, email, password_hash, is_verified, student_id)
                    VALUES (?, ?, ?, 0, ?)
                    """,
                    (clean_name, clean_email, pw_hash, student_id),
                )
                demo_otp = self._issue_otp(conn, clean_email, clean_name)

        return {
            "requires_otp": True,
            "email": clean_email,
            "message": f"We sent a 6-digit verification code to {clean_email}.",
            "demo_otp": demo_otp,
        }

    def verify_otp(self, email: str, code: str) -> dict[str, Any]:
        clean_email = self._normalize_email(email)
        clean_code = (code or "").strip()
        if not re.fullmatch(r"\d{6}", clean_code):
            raise ValueError("Verification code must be 6 digits.")

        with db_session() as conn:
            user_row = conn.execute(
                "SELECT * FROM users WHERE email = ?",
                (clean_email,),
            ).fetchone()
            if user_row is None:
                raise LookupError("No account found for this email address.")

            otp_row = conn.execute(
                """
                SELECT id, expires_at
                FROM otp_codes
                WHERE email = ? AND code = ? AND used = 0
                ORDER BY id DESC
                LIMIT 1
                """,
                (clean_email, clean_code),
            ).fetchone()

            if otp_row is None:
                raise ValueError("Invalid verification code. Please double-check and try again.")

            expires_dt = datetime.fromisoformat(otp_row["expires_at"])
            if expires_dt.tzinfo is None:
                expires_dt = expires_dt.replace(tzinfo=timezone.utc)

            if datetime.now(timezone.utc) > expires_dt:
                conn.execute("UPDATE otp_codes SET used = 1 WHERE id = ?", (otp_row["id"],))
                raise ValueError("This verification code has expired. Please request a new code.")

            conn.execute("UPDATE otp_codes SET used = 1 WHERE id = ?", (otp_row["id"],))
            conn.execute("UPDATE users SET is_verified = 1 WHERE id = ?", (user_row["id"],))

            updated_user = conn.execute(
                "SELECT * FROM users WHERE id = ?",
                (user_row["id"],),
            ).fetchone()

        user_dict = self._serialize_user(updated_user)
        token = self.create_session_token(
            user_id=user_dict["id"],
            email=user_dict["email"],
            student_id=user_dict["student_id"],
        )
        return {"token": token, "user": user_dict}

    def resend_otp(self, email: str) -> dict[str, Any]:
        clean_email = self._normalize_email(email)
        with db_session() as conn:
            user_row = conn.execute(
                "SELECT id, full_name FROM users WHERE email = ?",
                (clean_email,),
            ).fetchone()
            if user_row is None:
                raise LookupError("No account found for this email address.")
            demo_otp = self._issue_otp(conn, clean_email, user_row["full_name"])

        return {
            "requires_otp": True,
            "email": clean_email,
            "message": f"A new 6-digit verification code was sent to {clean_email}.",
            "demo_otp": demo_otp,
        }

    def login(self, email: str, password: str) -> dict[str, Any]:
        clean_email = self._normalize_email(email)
        with db_session() as conn:
            user_row = conn.execute(
                "SELECT * FROM users WHERE email = ?",
                (clean_email,),
            ).fetchone()
            if user_row is None or not self.verify_password(password, user_row["password_hash"]):
                raise PermissionError("Invalid email or password.")

            if not bool(user_row["is_verified"]):
                demo_otp = self._issue_otp(conn, clean_email, user_row["full_name"])
                return {
                    "requires_otp": True,
                    "email": clean_email,
                    "token": None,
                    "user": None,
                    "message": "Please verify your email address with the 6-digit code.",
                    "demo_otp": demo_otp,
                }

        user_dict = self._serialize_user(user_row)
        token = self.create_session_token(
            user_id=user_dict["id"],
            email=user_dict["email"],
            student_id=user_dict["student_id"],
        )
        return {
            "requires_otp": False,
            "email": clean_email,
            "token": token,
            "user": user_dict,
            "demo_otp": None,
        }

    def get_user_from_token(self, token: str) -> dict[str, Any]:
        payload = self.decode_session_token(token)
        user_id = int(payload["uid"])
        with db_session() as conn:
            user_row = conn.execute(
                "SELECT * FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
        if user_row is None or not bool(user_row["is_verified"]):
            raise PermissionError("User account not found or unverified.")
        return self._serialize_user(user_row)


auth_service = AuthService()

from app.users import get_user


def user_payload(user_id: int) -> dict:
    user = get_user(user_id)
    if user is None:
        return {"error": "not found"}
    return {"id": user.id, "name": user.name}

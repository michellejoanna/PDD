import os
"""Request checks and response headers shared by every route.

Rejects malformed JSON input with 400 instead of letting a route crash with 500, and adds
standard security headers to every response.
"""
from flask import jsonify, request

# Fields that must be text when a client sends them.
STRING_FIELDS = {
    'email', 'password', 'full_name', 'current_password', 'new_password', 'confirm_password',
    'food_name', 'meal_type', 'metric', 'date', 'username', 'phone', 'message', 'expected_food',
    'gender', 'dob', 'nationality', 'region', 'height', 'weight', 'exercise_type',
}
# Fields that must be a plain number or digit string when sent.
ID_FIELDS = {'user_id', 'log_id', 'goal_id'}
MAX_TEXT_LENGTH = 5000


def _bad_request(message):
    return jsonify({'status': 'error', 'message': message}), 400


def validate_json_body():
    if request.method not in ('POST', 'PUT', 'PATCH', 'DELETE') or not request.data:
        return None
    if not request.is_json:
        return None
    data = request.get_json(silent=True)
    if data is None:
        return _bad_request('Request body must be valid JSON.')
    if not isinstance(data, dict):
        return _bad_request('Request body must be a JSON object.')
    for key, value in data.items():
        if value is None:
            continue
        if key in STRING_FIELDS:
            if not isinstance(value, str):
                return _bad_request(f'{key} must be text.')
            if len(value) > MAX_TEXT_LENGTH:
                return _bad_request(f'{key} is too long.')
        elif key in ID_FIELDS:
            if isinstance(value, bool) or not (isinstance(value, int) or (isinstance(value, str) and value.isdigit())):
                return _bad_request(f'{key} must be a number.')
    return None


def validate_query_ids():
    for key in ID_FIELDS:
        value = request.args.get(key)
        if value is not None and not value.isdigit():
            return _bad_request(f'{key} must be a number.')
    return None


def add_security_headers(response):
    response.headers.setdefault('X-Content-Type-Options', 'nosniff')
    response.headers.setdefault('X-Frame-Options', 'DENY')
    response.headers.setdefault('Referrer-Policy', 'no-referrer')
    response.headers.setdefault('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
    response.headers.setdefault('Cross-Origin-Resource-Policy', 'same-site')
    if response.mimetype == 'application/json':
        response.headers.setdefault('Cache-Control', 'no-store')
    return response


def init_app(app):
    from werkzeug.exceptions import HTTPException

    @app.errorhandler(HTTPException)
    def _json_http_error(error):
        # API clients get JSON errors (not Flask's HTML pages), so headers and parsing stay consistent.
        return jsonify({'status': 'error', 'message': error.description or error.name}), error.code

    allowed_origins = {o.strip() for o in os.getenv('CORS_ORIGINS', 'https://michellejoanna.github.io').split(',') if o.strip()}

    @app.before_request
    def _validate_request():
        if request.method == 'OPTIONS':  # CORS preflight: answered with headers only
            return '', 204
        return validate_query_ids() or validate_json_body()

    @app.after_request
    def _cors(response):
        origin = request.headers.get('Origin')
        if origin in allowed_origins:
            response.headers['Access-Control-Allow-Origin'] = origin
            response.headers['Access-Control-Allow-Methods'] = 'GET, POST, PATCH, DELETE, OPTIONS'
            response.headers['Access-Control-Allow-Headers'] = 'Content-Type'
            response.headers['Vary'] = 'Origin'
        return response

    app.after_request(add_security_headers)

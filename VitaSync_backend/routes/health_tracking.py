import math
from datetime import datetime

from flask import Blueprint, jsonify, request

from models import DailyHealthLog, DailyLog, FoodLog, User, WorkoutLog, db
import nutrition

health_tracking_bp = Blueprint('health_tracking', __name__)

HEALTH_METRICS = {'steps', 'sleep_mins', 'workout_mins'}


def _parse_date(value):
    if not value:
        return datetime.utcnow().date()
    try:
        return datetime.strptime(str(value), '%Y-%m-%d').date()
    except ValueError:
        raise ValueError('date must use YYYY-MM-DD format') from None


def _parse_number(value, name, integer=False):
    if isinstance(value, bool):
        raise ValueError(f'{name} must be a non-negative number')
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ValueError(f'{name} must be a non-negative number') from None
    if not math.isfinite(number) or number < 0 or (integer and not number.is_integer()):
        suffix = ' integer' if integer else ''
        raise ValueError(f'{name} must be a non-negative{suffix}')
    return int(number) if integer else number


def _food_json(log):
    return {
        'id': log.id,
        'user_id': log.user_id,
        'date': log.date.isoformat(),
        'food_name': log.food_name,
        'calories': log.calories,
        'protein_g': log.protein_g,
        'carbs_g': log.carbs_g,
        'fats_g': log.fats_g,
        'meal_type': log.meal_type,
    }


def _estimate_or_error(food_name):
    found = nutrition.estimate(food_name)
    if found is None:
        raise ValueError(f'Could not work out the nutrition of "{food_name}". Try a common dish name, '
                         'for example "Masala Dosa", "2 Idli" or "Chicken Biryani".')
    return found


def _health_json(log):
    return {
        'id': log.id,
        'user_id': log.user_id,
        'date': log.date.isoformat(),
        'metric': log.metric,
        'value': log.value,
    }


def _sync_food_summary(user_id, log_date):
    total = db.session.query(db.func.coalesce(db.func.sum(FoodLog.calories), 0)).filter_by(
        user_id=user_id, date=log_date
    ).scalar()
    summary = DailyLog.query.filter_by(user_id=user_id, date=log_date).first()
    if summary is None:
        summary = DailyLog(user_id=user_id, date=log_date)
        db.session.add(summary)
    summary.calories_intake = int(total)


def _sync_health_summary(user_id, log_date):
    totals = dict(
        db.session.query(DailyHealthLog.metric, db.func.sum(DailyHealthLog.value))
        .filter_by(user_id=user_id, date=log_date)
        .group_by(DailyHealthLog.metric)
        .all()
    )
    summary = DailyLog.query.filter_by(user_id=user_id, date=log_date).first()
    if summary is None:
        summary = DailyLog(user_id=user_id, date=log_date)
        db.session.add(summary)
    workout_history_total = db.session.query(db.func.coalesce(db.func.sum(WorkoutLog.duration_mins), 0)).filter_by(
        user_id=user_id, date=log_date
    ).scalar()
    summary.steps_count = int(totals.get('steps', 0) or 0)
    summary.sleep_mins = int(totals.get('sleep_mins', 0) or 0)
    summary.workout_mins = int(totals.get('workout_mins', 0) or 0) + int(workout_history_total or 0)


def _require_user(user_id):
    if not user_id:
        return None, (jsonify({'status': 'error', 'message': 'user_id required'}), 400)
    user = db.session.get(User, user_id)
    if not user:
        return None, (jsonify({'status': 'error', 'message': 'User not found'}), 404)
    return user, None


@health_tracking_bp.route('/food_logs', methods=['GET', 'POST'])
def food_logs():
    if request.method == 'GET':
        user_id = request.args.get('user_id')
        _, error = _require_user(user_id)
        if error:
            return error
        query = FoodLog.query.filter_by(user_id=user_id)
        try:
            if request.args.get('date'):
                query = query.filter_by(date=_parse_date(request.args['date']))
        except ValueError as error:
            return jsonify({'status': 'error', 'message': str(error)}), 400
        return jsonify({'status': 'success', 'food_logs': [_food_json(log) for log in query.order_by(FoodLog.date.desc(), FoodLog.id.desc()).all()]}), 200

    data = request.get_json(silent=True) or {}
    user_id = data.get('user_id')
    _, error = _require_user(user_id)
    if error:
        return error
    food_name = str(data.get('food_name', '')).strip()
    if not food_name:
        return jsonify({'status': 'error', 'message': 'food_name is required'}), 400
    if len(food_name) > 100:
        return jsonify({'status': 'error', 'message': 'food_name must be 100 characters or fewer'}), 400
    try:
        log_date = _parse_date(data.get('date'))
        estimated = None
        if data.get('calories') in (None, ''):
            # Only the name was given (web Food Log): work out calories and macros from it.
            estimated = _estimate_or_error(food_name)
            calories = estimated['calories']
            macros = {field: estimated[field] for field in ('protein_g', 'carbs_g', 'fats_g')}
        else:
            calories = _parse_number(data.get('calories'), 'calories', integer=True)
            macros = {
                field: _parse_number(data.get(field, 0), field)
                for field in ('protein_g', 'carbs_g', 'fats_g')
            }
    except ValueError as error:
        return jsonify({'status': 'error', 'message': str(error)}), 400
    meal_type = str(data.get('meal_type', 'snack')).strip().lower()
    if meal_type not in {'breakfast', 'lunch', 'dinner', 'snack'}:
        return jsonify({'status': 'error', 'message': 'meal_type must be breakfast, lunch, dinner, or snack'}), 400

    log = FoodLog(user_id=user_id, date=log_date, food_name=food_name, calories=calories, meal_type=meal_type, **macros)
    db.session.add(log)
    _sync_food_summary(user_id, log_date)
    db.session.commit()
    body = {'status': 'success', 'message': 'Food log created', 'food_log': _food_json(log)}
    if estimated:
        body['matched'] = estimated['matched']
    return jsonify(body), 201


@health_tracking_bp.route('/food_logs/<int:log_id>', methods=['PATCH', 'DELETE'])
def food_log_detail(log_id):
    data = request.get_json(silent=True) or {}
    user_id = data.get('user_id') or request.args.get('user_id')
    _, error = _require_user(user_id)
    if error:
        return error
    log = FoodLog.query.filter_by(id=log_id, user_id=user_id).first()
    if not log:
        return jsonify({'status': 'error', 'message': 'Food log not found'}), 404

    old_date = log.date
    if request.method == 'DELETE':
        db.session.delete(log)
        _sync_food_summary(user_id, old_date)
        db.session.commit()
        return jsonify({'status': 'success', 'message': 'Food log deleted'}), 200

    updates = {}
    try:
        if 'food_name' in data:
            food_name = str(data['food_name']).strip()
            if not food_name or len(food_name) > 100:
                raise ValueError('food_name must contain 1 to 100 characters')
            updates['food_name'] = food_name
            if 'calories' not in data and food_name != log.food_name:
                # A renamed food gets its nutrition worked out again.
                estimated = _estimate_or_error(food_name)
                updates.update({field: estimated[field] for field in ('calories', 'protein_g', 'carbs_g', 'fats_g')})
        if 'calories' in data:
            updates['calories'] = _parse_number(data['calories'], 'calories', integer=True)
        for field in ('protein_g', 'carbs_g', 'fats_g'):
            if field in data:
                updates[field] = _parse_number(data[field], field)
        if 'meal_type' in data:
            meal_type = str(data['meal_type']).strip().lower()
            if meal_type not in {'breakfast', 'lunch', 'dinner', 'snack'}:
                raise ValueError('meal_type must be breakfast, lunch, dinner, or snack')
            updates['meal_type'] = meal_type
        if 'date' in data:
            updates['date'] = _parse_date(data['date'])
    except ValueError as error:
        return jsonify({'status': 'error', 'message': str(error)}), 400
    if not updates:
        return jsonify({'status': 'error', 'message': 'At least one field is required'}), 400

    for field, value in updates.items():
        setattr(log, field, value)
    _sync_food_summary(user_id, old_date)
    if log.date != old_date:
        _sync_food_summary(user_id, log.date)
    db.session.commit()
    return jsonify({'status': 'success', 'message': 'Food log updated', 'food_log': _food_json(log)}), 200


@health_tracking_bp.route('/health_logs', methods=['GET', 'POST'])
def health_logs():
    if request.method == 'GET':
        user_id = request.args.get('user_id')
        _, error = _require_user(user_id)
        if error:
            return error
        query = DailyHealthLog.query.filter_by(user_id=user_id)
        try:
            if request.args.get('date'):
                query = query.filter_by(date=_parse_date(request.args['date']))
        except ValueError as error:
            return jsonify({'status': 'error', 'message': str(error)}), 400
        logs = query.order_by(DailyHealthLog.date.desc(), DailyHealthLog.id.desc()).all()
        return jsonify({'status': 'success', 'health_logs': [_health_json(log) for log in logs]}), 200

    data = request.get_json(silent=True) or {}
    user_id = data.get('user_id')
    _, error = _require_user(user_id)
    if error:
        return error
    metric = str(data.get('metric', '')).strip().lower()
    if metric not in HEALTH_METRICS:
        return jsonify({'status': 'error', 'message': 'metric must be steps, sleep_mins, or workout_mins'}), 400
    try:
        log_date = _parse_date(data.get('date'))
        value = _parse_number(data.get('value'), 'value', integer=True)
    except ValueError as error:
        return jsonify({'status': 'error', 'message': str(error)}), 400

    log = DailyHealthLog(user_id=user_id, date=log_date, metric=metric, value=value)
    db.session.add(log)
    _sync_health_summary(user_id, log_date)
    db.session.commit()
    return jsonify({'status': 'success', 'message': 'Health log created', 'health_log': _health_json(log)}), 201


@health_tracking_bp.route('/health_logs/<int:log_id>', methods=['PATCH', 'DELETE'])
def health_log_detail(log_id):
    data = request.get_json(silent=True) or {}
    user_id = data.get('user_id') or request.args.get('user_id')
    _, error = _require_user(user_id)
    if error:
        return error
    log = DailyHealthLog.query.filter_by(id=log_id, user_id=user_id).first()
    if not log:
        return jsonify({'status': 'error', 'message': 'Health log not found'}), 404

    old_date = log.date
    if request.method == 'DELETE':
        db.session.delete(log)
        _sync_health_summary(user_id, old_date)
        db.session.commit()
        return jsonify({'status': 'success', 'message': 'Health log deleted'}), 200

    try:
        if 'metric' in data:
            metric = str(data['metric']).strip().lower()
            if metric not in HEALTH_METRICS:
                raise ValueError('metric must be steps, sleep_mins, or workout_mins')
            log.metric = metric
        if 'value' in data:
            log.value = _parse_number(data['value'], 'value', integer=True)
        if 'date' in data:
            log.date = _parse_date(data['date'])
        if not any(field in data for field in ('metric', 'value', 'date')):
            raise ValueError('At least one field is required')
    except ValueError as error:
        return jsonify({'status': 'error', 'message': str(error)}), 400

    _sync_health_summary(user_id, old_date)
    if log.date != old_date:
        _sync_health_summary(user_id, log.date)
    db.session.commit()
    return jsonify({'status': 'success', 'message': 'Health log updated', 'health_log': _health_json(log)}), 200
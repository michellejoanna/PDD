from flask import Blueprint, request, jsonify
import os
import re
import json
from google import genai
from dotenv import load_dotenv
from werkzeug.utils import secure_filename
from models import db, User, MasterBlueprint

load_dotenv()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

profile_bp = Blueprint('profile_bp', __name__)

UPLOAD_FOLDER = 'uploads'
from storage import UPLOAD_ROOT, upload_path
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg'}

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def update_regional_nutrition(user):
    """Regenerates the nutrition plan in MasterBlueprint based on the user's new region."""
    blueprint = MasterBlueprint.query.filter_by(user_id=user.id).first()
    if not blueprint or not user.region or not GEMINI_API_KEY:
        return False
        
    try:
        client = genai.Client(api_key=GEMINI_API_KEY)
        prompt = f"""
        Act as a professional dietitian. The user lives in {user.region}, {user.nationality}.
        Generate a localized, 1-day sample nutrition plan (Breakfast, Lunch, Dinner) tailored to locally available foods and regional cuisine in {user.region}, {user.nationality}.
        
        Return ONLY a strict JSON array (no markdown tags):
        [
            {{"day": "Mon", "meal_type": "Breakfast", "food": "Short Title (e.g. Local Dish)", "description": "Long detailed description with regional ingredients in {user.region}", "calories": 400, "time": "08:00 AM"}},
            {{"day": "Mon", "meal_type": "Lunch", "food": "Short Title", "description": "Long detailed description with regional ingredients in {user.region}", "calories": 600, "time": "01:00 PM"}},
            {{"day": "Mon", "meal_type": "Dinner", "food": "Short Title", "description": "Long detailed description with regional ingredients in {user.region}", "calories": 500, "time": "07:30 PM"}}
        ]
        """
        response = client.models.generate_content(model='gemini-2.5-flash', contents=prompt)
        clean_text = response.text.strip().replace('```json', '').replace('```', '')
        new_nutrition_plan = json.loads(clean_text)
        
        blueprint.nutrition_plan_json = json.dumps(new_nutrition_plan)
        db.session.commit()
        return True
    except Exception as e:
        print(f"Error updating regional nutrition: {e}")
        return False

@profile_bp.route('/get_profile', methods=['GET'])
def get_profile():
    user_id = request.args.get('user_id')
    user = User.query.get(user_id)
    if not user:
        return jsonify({'status': 'error', 'message': 'User not found.'}), 404

    return jsonify({
        'status': 'success',
        'username': user.username or "",
        'full_name': user.full_name or "",
        'phone': user.phone or "",
        'height': user.height or "",
        'weight': user.weight or "",
        'dob': user.dob or "",
        'gender': user.gender or "", # NEW
        'nationality': user.nationality or "",
        'region': user.region or "",
        'profile_image': user.profile_image or "" # NEW
    }), 200

@profile_bp.route('/update_profile', methods=['POST'])
def update_profile():
    user_id = request.form.get('user_id')
    user = User.query.get(user_id)

    if not user:
        return jsonify({'status': 'error', 'message': 'User not found.'}), 404

    # Username Logic
    new_username = request.form.get('username', user.username)
    if new_username and new_username != user.username:
        if User.query.filter_by(username=new_username).first():
            return jsonify({'status': 'error', 'message': 'Username already taken!'}), 409
        if ' ' in new_username:
            return jsonify({'status': 'error', 'message': 'Username cannot contain spaces.'}), 400
        user.username = new_username

    # Phone Logic
    new_phone = request.form.get('phone', user.phone)
    if new_phone and not re.match(r"^\d{10}$", new_phone.replace("-", "").replace(" ", "").replace("+", "")):
        return jsonify({'status': 'error', 'message': 'Phone must be exactly 10 digits.'}), 400
    user.phone = new_phone

    # Track old location values to detect changes
    old_nationality = user.nationality or ""
    old_region = user.region or ""

    # Update Text Fields & New Demographics
    user.full_name = request.form.get('full_name', user.full_name)
    user.height = request.form.get('height', user.height)
    user.weight = request.form.get('weight', user.weight)
    user.dob = request.form.get('dob', user.dob)
    user.gender = request.form.get('gender', user.gender) # NEW
    new_nationality = request.form.get('nationality', user.nationality)
    new_region = request.form.get('region', user.region)
    user.nationality = new_nationality
    user.region = new_region

    # Handle Image Upload (CRASH FIX IMPLEMENTED)
    # Handle Image Upload (CRASH FIX & AUTO-CLEANUP IMPLEMENTED)
    if 'profile_image' in request.files:
        file = request.files['profile_image']
        if file and allowed_file(file.filename):
            os.makedirs(UPLOAD_ROOT, exist_ok=True) # THIS FIXES THE CRASH
            
            # Auto-Cleanup: Delete old profile image to save server space!
            if user.profile_image and os.path.exists(upload_path(user.profile_image)):
                try:
                    os.remove(upload_path(user.profile_image))
                except Exception:
                    pass # Ignore if file doesn't exist or is locked
                    
            filename = secure_filename(f"user_{user_id}_{file.filename}")
            file.save(os.path.join(UPLOAD_ROOT, filename))
            # Stored as uploads/<name>: the URL path the web and Android apps request it on.
            user.profile_image = os.path.join(UPLOAD_FOLDER, filename)

    db.session.commit()

    # Check if location changed and regenerate regional nutrition plan
    location_changed = (old_nationality != (new_nationality or "")) or (old_region != (new_region or ""))
    nutrition_updated = False
    if location_changed and user.region:
        nutrition_updated = update_regional_nutrition(user)

    message = 'Profile updated successfully!'
    if nutrition_updated:
        message = f'Profile updated! Regional nutrition plan refreshed for {user.region}.'

    return jsonify({'status': 'success', 'message': message}), 200
import os
from flask import Flask, jsonify, send_from_directory
from models import db
from routes.signup import signup_bp
from routes.login import login_bp
from routes.profile import profile_bp
from routes.chatbot import chatbot_bp
from routes.home import home_bp
from routes.scanner import scanner_bp 
from routes.goal_engine import goal_bp 
from routes.blueprint_data import blueprint_data_bp # NEW IMPORT
from routes.health_tracking import health_tracking_bp

app = Flask(__name__)

database_url = os.getenv('DATABASE_URL', 'mysql+pymysql://root:@127.0.0.1:3307/vitasync')
# Some hosts hand out postgres:// URLs; SQLAlchemy only accepts postgresql://.
if database_url.startswith('postgres://'):
    database_url = database_url.replace('postgres://', 'postgresql://', 1)
app.config['SQLALCHEMY_DATABASE_URI'] = database_url
# Hosted databases drop idle connections; check each one before use.
app.config['SQLALCHEMY_ENGINE_OPTIONS'] = {'pool_pre_ping': True}
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db.init_app(app)

with app.app_context():
    db.create_all()
    # gunicorn --preload creates tables once, then forks workers; each opens its own connections.
    db.engine.dispose()

# Register the separated route files
app.register_blueprint(signup_bp)
app.register_blueprint(login_bp)
app.register_blueprint(profile_bp)
app.register_blueprint(chatbot_bp)
app.register_blueprint(home_bp)
app.register_blueprint(scanner_bp) 
app.register_blueprint(goal_bp)
app.register_blueprint(blueprint_data_bp) # REGISTER NEW FILE
app.register_blueprint(health_tracking_bp)

@app.route('/health', methods=['GET'])
def health_check():
    db.session.execute(db.text('SELECT 1'))
    return jsonify({'status': 'ok'}), 200

@app.route('/uploads/<filename>')
def uploaded_file(filename):
    return send_from_directory('uploads', filename)

if __name__ == '__main__':
    app.run(
        host='0.0.0.0',
        port=int(os.getenv('PORT', '5000')),
        debug=os.getenv('FLASK_DEBUG', '1') == '1',
        use_reloader=False,
    )
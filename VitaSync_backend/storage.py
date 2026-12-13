import os

# Where uploaded files are written. Vercel functions can only write to /tmp (files there do not
# survive between requests); everywhere else keep the original uploads/ folder next to app.py.
UPLOAD_ROOT = os.getenv('UPLOAD_DIR') or ('/tmp/uploads' if os.getenv('VERCEL') else 'uploads')


def upload_path(stored_path):
    """Disk path for a stored 'uploads/<name>' value."""
    return os.path.join(UPLOAD_ROOT, os.path.basename(stored_path))

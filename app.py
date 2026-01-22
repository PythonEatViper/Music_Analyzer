"""
Music Tools - Main Application
A collection of music processing tools
"""

import os
import tempfile
from flask import Flask, render_template, jsonify
from flask_cors import CORS

# Import feature modules
from features.clipper import clipper_bp
from features.tracks import tracks_bp
from features.spectrum import spectrum_bp
from features.editor import editor_bp

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 500 * 1024 * 1024  # 500MB max file size
CORS(app)  # Enable CORS for API requests

# Register feature blueprints
app.register_blueprint(clipper_bp, url_prefix='/clipper')
app.register_blueprint(tracks_bp, url_prefix='')
app.register_blueprint(spectrum_bp, url_prefix='')
app.register_blueprint(editor_bp, url_prefix='')


@app.errorhandler(413)
def request_entity_too_large(error):
    """Handle file too large error"""
    return jsonify({'error': 'File too large. Maximum size is 500MB.'}), 413


@app.route('/')
def index():
    """Main landing page with unified interface"""
    return render_template('index.html')


if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)


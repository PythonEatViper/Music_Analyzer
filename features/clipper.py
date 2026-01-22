"""
Audio Clipper Feature
Handles file uploads and audio clipping operations
"""

import os
import uuid
import subprocess
import json
from flask import Blueprint, request, jsonify, send_file, render_template
from werkzeug.utils import secure_filename
import tempfile

clipper_bp = Blueprint('clipper', __name__)

# Create temporary directories for this feature
UPLOAD_FOLDER = tempfile.mkdtemp(prefix='clipper_upload_')
OUTPUT_FOLDER = tempfile.mkdtemp(prefix='clipper_output_')

ALLOWED_EXTENSIONS = {'mp3', 'm4a', 'wav', 'ogg', 'flac'}


def allowed_file(filename):
    """Check if file extension is allowed"""
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def ensure_directories():
    """Ensure upload and output directories exist"""
    os.makedirs(UPLOAD_FOLDER, exist_ok=True)
    os.makedirs(OUTPUT_FOLDER, exist_ok=True)


def get_audio_duration(file_path):
    """Get audio duration in seconds using ffprobe"""
    try:
        cmd = [
            'ffprobe', '-v', 'quiet', '-print_format', 'json',
            '-show_format', file_path
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        data = json.loads(result.stdout)
        duration = float(data['format']['duration'])
        return duration
    except (subprocess.CalledProcessError, KeyError, ValueError) as e:
        raise Exception(f'Error getting audio duration: {str(e)}')


def clip_audio_ffmpeg(input_path, output_path, start_time, end_time):
    """Clip audio using ffmpeg"""
    try:
        duration = end_time - start_time
        cmd = [
            'ffmpeg', '-i', input_path,
            '-ss', str(start_time),
            '-t', str(duration),
            '-acodec', 'copy',
            '-y',  # Overwrite output file
            output_path
        ]
        subprocess.run(cmd, capture_output=True, check=True)
        return duration
    except subprocess.CalledProcessError as e:
        raise Exception(f'Error clipping audio: {e.stderr.decode()}')


@clipper_bp.route('/')
def clipper_index():
    """Serve the clipper HTML page"""
    return render_template('clipper.html')


@clipper_bp.route('/api/upload', methods=['POST'])
def upload_file():
    """Handle audio file upload"""
    if 'file' not in request.files:
        return jsonify({'error': 'No file provided'}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    if not allowed_file(file.filename):
        return jsonify({'error': 'Invalid file type. Allowed: mp3, m4a, wav, ogg, flac'}), 400
    
    try:
        ensure_directories()
        filename = secure_filename(file.filename)
        file_id = str(uuid.uuid4())
        file_path = os.path.join(UPLOAD_FOLDER, f"{file_id}_{filename}")
        file.save(file_path)
        
        # Get audio duration using ffprobe
        duration_seconds = get_audio_duration(file_path)
        duration_ms = int(duration_seconds * 1000)
        
        return jsonify({
            'file_id': file_id,
            'filename': filename,
            'duration': duration_ms,
            'duration_seconds': duration_seconds
        }), 200
    
    except Exception as e:
        return jsonify({'error': f'Error processing file: {str(e)}'}), 500


@clipper_bp.route('/api/clip', methods=['POST'])
def clip_audio():
    """Clip audio based on start and end times and add to track library"""
    data = request.json
    
    if not all(key in data for key in ['file_id', 'start_time', 'end_time']):
        return jsonify({'error': 'Missing required parameters'}), 400
    
    file_id = data['file_id']
    start_time = float(data['start_time'])  # in seconds
    end_time = float(data['end_time'])  # in seconds
    
    if start_time < 0 or end_time <= start_time:
        return jsonify({'error': 'Invalid time range'}), 400
    
    try:
        ensure_directories()
        # Find the uploaded file
        uploaded_files = [
            f for f in os.listdir(UPLOAD_FOLDER)
            if f.startswith(file_id)
        ]
        
        if not uploaded_files:
            return jsonify({'error': 'File not found'}), 404
        
        input_path = os.path.join(UPLOAD_FOLDER, uploaded_files[0])
        
        # Get actual audio duration to ensure end_time doesn't exceed it
        max_duration = get_audio_duration(input_path)
        end_time = min(end_time, max_duration)
        
        # Import track management
        from features.tracks import load_tracks_metadata, save_tracks_metadata, TRACKS_FOLDER, get_audio_info
        from datetime import datetime
        
        # Clip audio using ffmpeg
        track_id = str(uuid.uuid4())
        track_filename = f"{track_id}.wav"
        output_path = os.path.join(TRACKS_FOLDER, track_filename)
        os.makedirs(TRACKS_FOLDER, exist_ok=True)
        
        clipped_duration = clip_audio_ffmpeg(input_path, output_path, start_time, end_time)
        
        # Get audio info
        audio_info = get_audio_info(output_path)
        
        # Add to track library
        metadata = load_tracks_metadata()
        original_filename = uploaded_files[0].replace(f"{file_id}_", "")
        metadata[track_id] = {
            'id': track_id,
            'name': f"clipped_{original_filename}",
            'filename': track_filename,
            'path': output_path,
            'duration': audio_info['duration'],
            'sample_rate': audio_info['sample_rate'],
            'channels': audio_info['channels'],
            'format': audio_info['format'],
            'source': 'clip',
            'created_at': datetime.now().isoformat()
        }
        save_tracks_metadata(metadata)
        
        return jsonify({
            'track_id': track_id,
            'filename': track_filename,
            'duration': int(clipped_duration * 1000),
            'duration_seconds': clipped_duration
        }), 200
    
    except Exception as e:
        return jsonify({'error': f'Error clipping audio: {str(e)}'}), 500


@clipper_bp.route('/api/download/<output_id>')
def download_file(output_id):
    """Download the clipped audio file"""
    try:
        ensure_directories()
        # Find the output file
        output_files = [
            f for f in os.listdir(OUTPUT_FOLDER)
            if output_id in f
        ]
        
        if not output_files:
            return jsonify({'error': 'File not found'}), 404
        
        output_path = os.path.join(OUTPUT_FOLDER, output_files[0])
        return send_file(
            output_path,
            as_attachment=True,
            download_name=output_files[0]
        )
    
    except Exception as e:
        return jsonify({'error': f'Error downloading file: {str(e)}'}), 500


@clipper_bp.route('/api/cleanup', methods=['POST'])
def cleanup():
    """Clean up temporary files"""
    try:
        data = request.json
        file_id = data.get('file_id')
        output_id = data.get('output_id')
        
        if file_id:
            uploaded_files = [
                f for f in os.listdir(UPLOAD_FOLDER)
                if f.startswith(file_id)
            ]
            for f in uploaded_files:
                os.remove(os.path.join(UPLOAD_FOLDER, f))
        
        if output_id:
            output_files = [
                f for f in os.listdir(OUTPUT_FOLDER)
                if output_id in f
            ]
            for f in output_files:
                os.remove(os.path.join(OUTPUT_FOLDER, f))
        
        return jsonify({'message': 'Cleanup successful'}), 200
    
    except Exception as e:
        return jsonify({'error': f'Error during cleanup: {str(e)}'}), 500


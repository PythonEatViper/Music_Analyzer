"""
Track Management Feature
Handles CRUD operations for tracks (uploaded, clipped, or generated)
"""

import os
import json
import uuid
import subprocess
from datetime import datetime
from flask import Blueprint, request, jsonify, send_file
from werkzeug.utils import secure_filename
import tempfile

tracks_bp = Blueprint('tracks', __name__)

# Storage directories
TRACKS_FOLDER = os.path.join(tempfile.gettempdir(), 'music_tools_tracks')
TRACKS_METADATA_FILE = os.path.join(TRACKS_FOLDER, 'tracks_metadata.json')
CODE_FOLDER = os.path.join(TRACKS_FOLDER, 'code')

# Ensure directories exist
os.makedirs(TRACKS_FOLDER, exist_ok=True)
os.makedirs(CODE_FOLDER, exist_ok=True)


def load_tracks_metadata():
    """Load tracks metadata from JSON file"""
    if os.path.exists(TRACKS_METADATA_FILE):
        try:
            with open(TRACKS_METADATA_FILE, 'r') as f:
                return json.load(f)
        except (json.JSONDecodeError, IOError):
            return {}
    return {}


def save_tracks_metadata(metadata):
    """Save tracks metadata to JSON file"""
    try:
        with open(TRACKS_METADATA_FILE, 'w') as f:
            json.dump(metadata, f, indent=2)
    except IOError as e:
        raise Exception(f'Error saving metadata: {str(e)}')


def get_audio_info(file_path):
    """Get audio file information using ffprobe"""
    try:
        cmd = [
            'ffprobe', '-v', 'quiet', '-print_format', 'json',
            '-show_format', '-show_streams', file_path
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        data = json.loads(result.stdout)
        
        format_info = data.get('format', {})
        stream = data.get('streams', [{}])[0]
        
        duration = float(format_info.get('duration', 0))
        sample_rate = int(stream.get('sample_rate', 44100))
        channels = int(stream.get('channels', 2))
        codec = stream.get('codec_name', 'unknown')
        
        return {
            'duration': duration,
            'sample_rate': sample_rate,
            'channels': channels,
            'format': codec,
            'bitrate': int(format_info.get('bit_rate', 0)) if format_info.get('bit_rate') else None
        }
    except (subprocess.CalledProcessError, KeyError, ValueError, IndexError) as e:
        # Fallback values if ffprobe fails
        return {
            'duration': 0,
            'sample_rate': 44100,
            'channels': 2,
            'format': 'unknown',
            'bitrate': None
        }


@tracks_bp.route('/api/tracks', methods=['GET'])
def list_tracks():
    """Get all tracks"""
    try:
        metadata = load_tracks_metadata()
        tracks = []
        
        for track_id, track_data in metadata.items():
            track_info = {
                'id': track_id,
                'name': track_data.get('name', 'Unknown'),
                'duration': track_data.get('duration', 0),
                'created_at': track_data.get('created_at', ''),
                'source': track_data.get('source', 'unknown'),  # 'upload', 'clip', 'generated'
                'sample_rate': track_data.get('sample_rate', 44100),
                'channels': track_data.get('channels', 2),
                'format': track_data.get('format', 'unknown')
            }
            tracks.append(track_info)
        
        # Sort by creation date (newest first)
        tracks.sort(key=lambda x: x['created_at'], reverse=True)
        
        return jsonify({'tracks': tracks}), 200
    
    except Exception as e:
        return jsonify({'error': f'Error listing tracks: {str(e)}'}), 500


@tracks_bp.route('/api/tracks', methods=['POST'])
def create_track():
    """Create a new track from uploaded file"""
    if 'file' not in request.files:
        return jsonify({'error': 'No file provided'}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    try:
        # Generate unique track ID
        track_id = str(uuid.uuid4())
        filename = secure_filename(file.filename)
        file_extension = filename.rsplit('.', 1)[1].lower() if '.' in filename else 'wav'
        
        # Save file
        track_filename = f"{track_id}.{file_extension}"
        track_path = os.path.join(TRACKS_FOLDER, track_filename)
        file.save(track_path)
        
        # Get audio info
        audio_info = get_audio_info(track_path)
        
        # Create metadata
        metadata = load_tracks_metadata()
        metadata[track_id] = {
            'id': track_id,
            'name': filename,
            'filename': track_filename,
            'path': track_path,
            'duration': audio_info['duration'],
            'sample_rate': audio_info['sample_rate'],
            'channels': audio_info['channels'],
            'format': audio_info['format'],
            'bitrate': audio_info['bitrate'],
            'source': request.form.get('source', 'upload'),
            'created_at': datetime.now().isoformat()
        }
        
        save_tracks_metadata(metadata)
        
        return jsonify({
            'id': track_id,
            'name': filename,
            'duration': audio_info['duration'],
            'sample_rate': audio_info['sample_rate'],
            'channels': audio_info['channels'],
            'format': audio_info['format']
        }), 201
    
    except Exception as e:
        return jsonify({'error': f'Error creating track: {str(e)}'}), 500


@tracks_bp.route('/api/tracks/<track_id>', methods=['GET'])
def get_track(track_id):
    """Get track information"""
    try:
        metadata = load_tracks_metadata()
        
        if track_id not in metadata:
            return jsonify({'error': 'Track not found'}), 404
        
        track_data = metadata[track_id]
        return jsonify({
            'id': track_id,
            'name': track_data.get('name', 'Unknown'),
            'duration': track_data.get('duration', 0),
            'sample_rate': track_data.get('sample_rate', 44100),
            'channels': track_data.get('channels', 2),
            'format': track_data.get('format', 'unknown'),
            'bitrate': track_data.get('bitrate'),
            'source': track_data.get('source', 'unknown'),
            'created_at': track_data.get('created_at', '')
        }), 200
    
    except Exception as e:
        return jsonify({'error': f'Error getting track: {str(e)}'}), 500


@tracks_bp.route('/api/tracks/<track_id>/play', methods=['GET'])
def play_track(track_id):
    """Stream track audio for playback"""
    try:
        metadata = load_tracks_metadata()
        
        if track_id not in metadata:
            return jsonify({'error': 'Track not found'}), 404
        
        track_path = metadata[track_id]['path']
        
        if not os.path.exists(track_path):
            return jsonify({'error': 'Track file not found'}), 404
        
        return send_file(track_path, mimetype='audio/wav')
    
    except Exception as e:
        return jsonify({'error': f'Error playing track: {str(e)}'}), 500


@tracks_bp.route('/api/tracks/<track_id>/download', methods=['GET'])
def download_track(track_id):
    """Download track file"""
    try:
        metadata = load_tracks_metadata()
        
        if track_id not in metadata:
            return jsonify({'error': 'Track not found'}), 404
        
        track_data = metadata[track_id]
        track_path = track_data['path']
        track_name = track_data['name']
        
        if not os.path.exists(track_path):
            return jsonify({'error': 'Track file not found'}), 404
        
        return send_file(
            track_path,
            as_attachment=True,
            download_name=track_name
        )
    
    except Exception as e:
        return jsonify({'error': f'Error downloading track: {str(e)}'}), 500


@tracks_bp.route('/api/tracks/<track_id>', methods=['DELETE'])
def delete_track(track_id):
    """Delete a track"""
    try:
        metadata = load_tracks_metadata()
        
        if track_id not in metadata:
            return jsonify({'error': 'Track not found'}), 404
        
        track_data = metadata[track_id]
        track_path = track_data.get('path')
        
        # Delete file if exists
        if track_path and os.path.exists(track_path):
            os.remove(track_path)
        
        # Delete code if exists
        code_path = os.path.join(CODE_FOLDER, f"{track_id}.py")
        if os.path.exists(code_path):
            os.remove(code_path)
        
        # Remove from metadata
        del metadata[track_id]
        save_tracks_metadata(metadata)
        
        return jsonify({'message': 'Track deleted successfully'}), 200
    
    except Exception as e:
        return jsonify({'error': f'Error deleting track: {str(e)}'}), 500


@tracks_bp.route('/api/tracks/<track_id>/code', methods=['GET'])
def get_track_code(track_id):
    """Get code associated with a track"""
    try:
        code_path = os.path.join(CODE_FOLDER, f"{track_id}.py")
        
        if os.path.exists(code_path):
            with open(code_path, 'r') as f:
                code = f.read()
            return jsonify({'code': code}), 200
        else:
            return jsonify({'code': None}), 200
    
    except Exception as e:
        return jsonify({'error': f'Error getting code: {str(e)}'}), 500


@tracks_bp.route('/api/tracks/<track_id>/code', methods=['POST'])
def save_track_code(track_id):
    """Save code for a track"""
    try:
        metadata = load_tracks_metadata()
        
        if track_id not in metadata:
            return jsonify({'error': 'Track not found'}), 404
        
        data = request.json
        code = data.get('code', '')
        
        code_path = os.path.join(CODE_FOLDER, f"{track_id}.py")
        with open(code_path, 'w') as f:
            f.write(code)
        
        return jsonify({'message': 'Code saved successfully'}), 200
    
    except Exception as e:
        return jsonify({'error': f'Error saving code: {str(e)}'}), 500


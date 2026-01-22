"""
Code Editor Feature
Handles Python code execution for track generation
"""

import os
import sys
import uuid
import subprocess
import tempfile
import importlib.util
from flask import Blueprint, request, jsonify
from features.tracks import load_tracks_metadata, save_tracks_metadata, TRACKS_FOLDER, CODE_FOLDER, get_audio_info
from datetime import datetime

editor_bp = Blueprint('editor', __name__)

# Allowed imports for security
ALLOWED_MODULES = {
    'numpy', 'scipy', 'scipy.io', 'scipy.signal', 'scipy.fft',
    'librosa', 'matplotlib', 'matplotlib.pyplot',
    'math', 'random', 'json', 'os', 'sys', 'tempfile'
}


def get_code_templates():
    """Get available code templates"""
    templates = {
        'atmospheric_brick': '''import numpy as np
from scipy.io import wavfile

def generate_stereo_void(filename, frequency=220, duration=6.0, sample_rate=44100):
    t = np.linspace(0, duration, int(sample_rate * duration), False)

    def create_layer(lfo_speed, detune_amount):
        wiggles = 4.0 * np.sin(2 * np.pi * lfo_speed * t)
        phase_main = 2 * np.pi * (frequency * t + np.cumsum(wiggles) / sample_rate)
        phase_twin = 2 * np.pi * ((frequency + detune_amount) * t + np.cumsum(wiggles) / sample_rate)
        
        wave = 0.4 * np.sin(phase_main) + 0.3 * np.sin(phase_twin)
        noise = np.cumsum(np.random.normal(0, 0.008, len(t))) 
        return wave + (noise * 0.12)

    left_channel = create_layer(lfo_speed=3.5, detune_amount=1.2)
    right_channel = create_layer(lfo_speed=3.7, detune_amount=1.8)

    env = np.concatenate([np.linspace(0, 1, int(2*sample_rate)), 
                          np.ones(len(t)-int(5*sample_rate)), 
                          np.linspace(1, 0, int(3*sample_rate))])

    stereo_audio = np.vstack((left_channel * env, right_channel * env)).T
    
    stereo_audio /= np.max(np.abs(stereo_audio))
    wavfile.write(filename, sample_rate, (stereo_audio * 32767).astype(np.int16))
    print(f"Track generated: {filename}")

generate_stereo_void('output.wav')
''',
        'sine_wave': '''import numpy as np
from scipy.io import wavfile

def generate_sine_wave(filename, frequency=440, duration=3.0, sample_rate=44100):
    t = np.linspace(0, duration, int(sample_rate * duration), False)
    wave = np.sin(2 * np.pi * frequency * t)
    
    wave /= np.max(np.abs(wave))
    wavfile.write(filename, sample_rate, (wave * 32767).astype(np.int16))
    print(f"Sine wave generated: {filename}")

generate_sine_wave('output.wav')
''',
        'noise': '''import numpy as np
from scipy.io import wavfile

def generate_noise(filename, duration=3.0, sample_rate=44100):
    t = np.linspace(0, duration, int(sample_rate * duration), False)
    noise = np.random.normal(0, 0.1, len(t))
    
    # Apply envelope
    env = np.linspace(0, 1, int(0.1 * sample_rate))
    env = np.concatenate([env, np.ones(len(t) - 2 * len(env)), env[::-1]])
    noise *= env
    
    noise /= np.max(np.abs(noise))
    wavfile.write(filename, sample_rate, (noise * 32767).astype(np.int16))
    print(f"Noise generated: {filename}")

generate_noise('output.wav')
'''
    }
    return templates


def validate_code(code):
    """Basic code validation (check for dangerous operations)"""
    dangerous_patterns = [
        'import os.system',
        'import subprocess',
        '__import__',
        'eval(',
        'exec(',
        'open(',
        'file(',
        'input(',
        'raw_input('
    ]
    
    code_lower = code.lower()
    for pattern in dangerous_patterns:
        if pattern in code_lower:
            return False, f'Dangerous pattern detected: {pattern}'
    
    return True, None


@editor_bp.route('/api/editor/templates', methods=['GET'])
def list_templates():
    """List available code templates"""
    templates = get_code_templates()
    template_list = [{'name': name, 'description': name.replace('_', ' ').title()} 
                     for name in templates.keys()]
    return jsonify({'templates': template_list}), 200


@editor_bp.route('/api/editor/templates/<template_name>', methods=['GET'])
def get_template(template_name):
    """Get a specific code template"""
    templates = get_code_templates()
    
    if template_name not in templates:
        return jsonify({'error': 'Template not found'}), 404
    
    return jsonify({'code': templates[template_name]}), 200


@editor_bp.route('/api/editor/execute', methods=['POST'])
def execute_code():
    """Execute Python code and generate track"""
    data = request.json
    
    if 'code' not in data:
        return jsonify({'error': 'No code provided'}), 400
    
    code = data['code']
    track_id = data.get('track_id')  # Optional: update existing track
    
    # Validate code
    is_valid, error_msg = validate_code(code)
    if not is_valid:
        return jsonify({'error': error_msg}), 400
    
    try:
        # Create temporary file for code execution
        with tempfile.NamedTemporaryFile(mode='w', suffix='.py', delete=False) as code_file:
            code_file.write(code)
            code_file_path = code_file.name
        
        # Create temporary output directory
        output_dir = tempfile.mkdtemp(prefix='music_tools_exec_')
        os.chdir(output_dir)
        
        # Modify code to save to output.wav in temp directory
        modified_code = code.replace("'output.wav'", f"'{os.path.join(output_dir, 'output.wav')}'")
        modified_code = modified_code.replace('"output.wav"', f'"{os.path.join(output_dir, "output.wav")}"')
        
        # Write modified code
        with open(code_file_path, 'w') as f:
            f.write(modified_code)
        
        # Execute code
        result = subprocess.run(
            [sys.executable, code_file_path],
            capture_output=True,
            text=True,
            timeout=30,  # 30 second timeout
            cwd=output_dir
        )
        
        # Check for output file
        output_file = os.path.join(output_dir, 'output.wav')
        
        if not os.path.exists(output_file):
            # Try to find any .wav file
            wav_files = [f for f in os.listdir(output_dir) if f.endswith('.wav')]
            if wav_files:
                output_file = os.path.join(output_dir, wav_files[0])
            else:
                return jsonify({
                    'error': 'No output file generated',
                    'stdout': result.stdout,
                    'stderr': result.stderr
                }), 400
        
        # Create or update track
        if track_id:
            # Update existing track
            metadata = load_tracks_metadata()
            if track_id in metadata:
                # Replace file
                old_path = metadata[track_id]['path']
                if os.path.exists(old_path):
                    os.remove(old_path)
                
                track_filename = f"{track_id}.wav"
                new_path = os.path.join(TRACKS_FOLDER, track_filename)
                os.rename(output_file, new_path)
                
                # Update metadata
                audio_info = get_audio_info(new_path)
                metadata[track_id].update({
                    'duration': audio_info['duration'],
                    'sample_rate': audio_info['sample_rate'],
                    'channels': audio_info['channels'],
                    'format': audio_info['format'],
                    'updated_at': datetime.now().isoformat()
                })
                
                save_tracks_metadata(metadata)
                
                # Save code
                code_path = os.path.join(CODE_FOLDER, f"{track_id}.py")
                with open(code_path, 'w') as f:
                    f.write(code)
                
                return jsonify({
                    'message': 'Track updated successfully',
                    'track_id': track_id,
                    'stdout': result.stdout,
                    'stderr': result.stderr
                }), 200
        
        # Create new track
        new_track_id = str(uuid.uuid4())
        track_filename = f"{new_track_id}.wav"
        new_path = os.path.join(TRACKS_FOLDER, track_filename)
        os.rename(output_file, new_path)
        
        # Get audio info
        audio_info = get_audio_info(new_path)
        
        # Create metadata
        metadata = load_tracks_metadata()
        metadata[new_track_id] = {
            'id': new_track_id,
            'name': f'generated_{new_track_id[:8]}.wav',
            'filename': track_filename,
            'path': new_path,
            'duration': audio_info['duration'],
            'sample_rate': audio_info['sample_rate'],
            'channels': audio_info['channels'],
            'format': audio_info['format'],
            'source': 'generated',
            'created_at': datetime.now().isoformat()
        }
        save_tracks_metadata(metadata)
        
        # Save code
        code_path = os.path.join(CODE_FOLDER, f"{new_track_id}.py")
        with open(code_path, 'w') as f:
            f.write(code)
        
        # Cleanup
        os.remove(code_file_path)
        os.chdir('/')  # Change back to root
        
        return jsonify({
            'message': 'Track generated successfully',
            'track_id': new_track_id,
            'stdout': result.stdout,
            'stderr': result.stderr
        }), 200
    
    except subprocess.TimeoutExpired:
        return jsonify({'error': 'Code execution timed out (30s limit)'}), 400
    except Exception as e:
        return jsonify({'error': f'Error executing code: {str(e)}'}), 500


"""
Spectrum Analysis Feature
Generates spectrograms for tracks
"""

import os
import io
import base64
import numpy as np
import matplotlib
matplotlib.use('Agg')  # Use non-interactive backend
import matplotlib.pyplot as plt
import librosa
from flask import Blueprint, request, jsonify, send_file
from features.tracks import load_tracks_metadata, TRACKS_FOLDER

spectrum_bp = Blueprint('spectrum', __name__)

# Cache directory for spectrograms
SPECTRUM_CACHE = os.path.join(TRACKS_FOLDER, 'spectrograms')
os.makedirs(SPECTRUM_CACHE, exist_ok=True)


def generate_spectrogram(audio_path, output_path=None, height=200, width=800, dpi=100):
    """
    Generate spectrogram image for an audio file
    
    Args:
        audio_path: Path to audio file
        output_path: Optional path to save image
        height: Height of spectrogram in pixels
        width: Width of spectrogram in pixels
        dpi: Resolution (dots per inch) - higher = better quality
    
    Returns:
        Path to saved image or image data
    """
    try:
        # Load audio file
        y, sr = librosa.load(audio_path, sr=None)
        
        # Compute spectrogram with higher resolution
        # Use n_fft=2048 for better frequency resolution
        # Use hop_length=512 for better time resolution
        D = librosa.amplitude_to_db(np.abs(librosa.stft(y, n_fft=2048, hop_length=512)), ref=np.max)
        
        # Create figure with specified DPI
        fig, ax = plt.subplots(figsize=(width/dpi, height/dpi), dpi=dpi)
        librosa.display.specshow(D, sr=sr, x_axis='time', y_axis='hz', ax=ax, 
                                 hop_length=512, n_fft=2048)
        
        # Set frequency range (0-8kHz for audible range)
        ax.set_ylim(0, 8000)
        ax.set_ylabel('Frequency (Hz)')
        ax.set_xlabel('Time')
        
        # Remove margins
        plt.tight_layout()
        
        # Save or return
        if output_path:
            plt.savefig(output_path, format='png', bbox_inches='tight', dpi=dpi, 
                       facecolor='black', edgecolor='none')
            plt.close()
            return output_path
        else:
            # Return as base64 string
            img_buffer = io.BytesIO()
            plt.savefig(img_buffer, format='png', bbox_inches='tight', dpi=dpi,
                       facecolor='black', edgecolor='none')
            plt.close()
            img_buffer.seek(0)
            return base64.b64encode(img_buffer.read()).decode('utf-8')
    
    except Exception as e:
        raise Exception(f'Error generating spectrogram: {str(e)}')


@spectrum_bp.route('/api/tracks/<track_id>/spectrum', methods=['GET'])
def get_track_spectrum(track_id):
    """Get spectrogram for a track"""
    try:
        metadata = load_tracks_metadata()
        
        if track_id not in metadata:
            return jsonify({'error': 'Track not found'}), 404
        
        track_data = metadata[track_id]
        track_path = track_data['path']
        
        if not os.path.exists(track_path):
            return jsonify({'error': 'Track file not found'}), 404
        
        # Check cache first
        cache_path = os.path.join(SPECTRUM_CACHE, f"{track_id}.png")
        
        if not os.path.exists(cache_path):
            # Generate and cache
            generate_spectrogram(track_path, cache_path)
        
        return send_file(cache_path, mimetype='image/png')
    
    except Exception as e:
        return jsonify({'error': f'Error generating spectrogram: {str(e)}'}), 500


@spectrum_bp.route('/api/tracks/<track_id>/spectrum/full', methods=['GET'])
def get_track_spectrum_full(track_id):
    """Get high-resolution full-size spectrogram for zooming"""
    try:
        metadata = load_tracks_metadata()
        
        if track_id not in metadata:
            return jsonify({'error': 'Track not found'}), 404
        
        track_data = metadata[track_id]
        track_path = track_data['path']
        
        if not os.path.exists(track_path):
            return jsonify({'error': 'Track file not found'}), 404
        
        # Check for zoom level parameter
        zoom = request.args.get('zoom', '1')
        try:
            zoom_level = float(zoom)
            zoom_level = max(1, min(zoom_level, 5))  # Limit between 1x and 5x
        except (ValueError, TypeError):
            zoom_level = 1
        
        # Generate very high-resolution spectrogram for zooming
        # Base resolution: 3000x2000 at 300 DPI = 9000x6000 pixels (very high quality)
        # This allows zooming up to 5x without significant pixelation
        base_width = 3000
        base_height = 2000
        dpi = 300  # High DPI for crisp rendering
        
        # For zoom levels > 1, we could generate even higher res, but 300 DPI should be enough
        # Just use the same high-res image for all zoom levels (canvas handles the scaling)
        width = base_width
        height = base_height
        
        cache_path = os.path.join(SPECTRUM_CACHE, f"{track_id}_full.png")
        
        # Generate if doesn't exist
        if not os.path.exists(cache_path):
            generate_spectrogram(track_path, cache_path, height=height, width=width, dpi=dpi)
        
        return send_file(cache_path, mimetype='image/png')
    
    except Exception as e:
        return jsonify({'error': f'Error generating spectrogram: {str(e)}'}), 500


@spectrum_bp.route('/api/tracks/<track_id>/frequency-analysis', methods=['GET'])
def get_frequency_analysis(track_id):
    """Get frequency analysis data for a track"""
    try:
        metadata = load_tracks_metadata()
        
        if track_id not in metadata:
            return jsonify({'error': 'Track not found'}), 404
        
        track_data = metadata[track_id]
        track_path = track_data['path']
        
        if not os.path.exists(track_path):
            return jsonify({'error': 'Track file not found'}), 404
        
        # Load audio
        y, sr = librosa.load(track_path, sr=None)
        
        # Compute spectral features
        stft = librosa.stft(y)
        magnitude = np.abs(stft)
        
        # Frequency analysis
        frequencies = librosa.fft_frequencies(sr=sr)
        peak_freq_idx = np.argmax(np.mean(magnitude, axis=1))
        peak_frequency = frequencies[peak_freq_idx]
        
        # RMS level
        rms = librosa.feature.rms(y=y)[0]
        avg_rms = np.mean(rms)
        
        # Frequency range
        magnitude_db = librosa.amplitude_to_db(magnitude, ref=np.max)
        active_freqs = frequencies[np.max(magnitude_db, axis=1) > -60]  # Above -60dB
        freq_min = float(np.min(active_freqs)) if len(active_freqs) > 0 else 0
        freq_max = float(np.max(active_freqs)) if len(active_freqs) > 0 else sr / 2
        
        return jsonify({
            'peak_frequency': float(peak_frequency),
            'frequency_range': {
                'min': freq_min,
                'max': freq_max
            },
            'rms_level': float(avg_rms)
        }), 200
    
    except Exception as e:
        return jsonify({'error': f'Error analyzing frequency: {str(e)}'}), 500


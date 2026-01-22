/**
 * Music Tools - Main JavaScript
 * Handles track management, playback, UI controls, code editor, and info panel
 */

// Global state
window.AppState = {
    tracks: [],
    currentPlayingTrack: null,
    infoPanel: null,
    codeEditor: null,
    trackManager: null
};

// Track Card Class
class TrackCard {
    constructor(trackData) {
        this.id = trackData.id;
        this.name = trackData.name;
        this.duration = trackData.duration;
        this.sampleRate = trackData.sample_rate || 44100;
        this.channels = trackData.channels || 2;
        this.format = trackData.format || 'unknown';
        this.source = trackData.source || 'unknown';
        this.audioElement = null;
        this.volume = 0; // dB value (0 = no change)
        this.isPlaying = false;
        this.isExpanded = false;
    }
    
    render() {
        return `
            <div class="track-card" data-track-id="${this.id}">
                <div class="track-controls-panel">
                    <div class="transport-controls">
                        <button class="btn-transport btn-play" data-action="play" data-track-id="${this.id}" title="Play">▶</button>
                        <button class="btn-transport btn-pause" data-action="pause" data-track-id="${this.id}" title="Pause" style="display: none;">⏸</button>
                        <button class="btn-transport btn-stop" data-action="stop" data-track-id="${this.id}" title="Stop">⏹</button>
                    </div>
                    
                    <div class="volume-control">
                        <div class="volume-label">
                            <span class="volume-icon">🔊</span>
                            <span class="volume-text">Volume:</span>
                        </div>
                        <div class="volume-slider-container">
                            <input type="range" 
                                   class="volume-slider" 
                                   min="-60" 
                                   max="6" 
                                   value="0" 
                                   step="0.1"
                                   data-track-id="${this.id}">
                            <div class="volume-display">
                                <span class="volume-db">0.0</span>
                                <span class="volume-unit">dB</span>
                            </div>
                        </div>
                    </div>
                    
                    <div class="action-controls">
                        <button class="btn-action btn-save" data-action="save" data-track-id="${this.id}" title="Save">💾 Save</button>
                        <button class="btn-action btn-info" data-action="info" data-track-id="${this.id}" title="View Info">📊 Info</button>
                        <button class="btn-action btn-edit-code" data-action="edit-code" data-track-id="${this.id}" title="Edit Code">📝 Edit Code</button>
                        <button class="btn-action btn-delete" data-action="delete" data-track-id="${this.id}" title="Delete">🗑️ Delete</button>
                    </div>
                </div>
                
                <div class="track-content">
                    <div class="track-header">
                        <div class="track-name">${this.name}</div>
                        <div class="track-duration">${this.formatTime(this.duration)}</div>
                    </div>
                    
                    <div class="spectrogram-preview-container">
                        <div class="spectrogram-preview" data-track-id="${this.id}" title="Click to view full spectrogram">
                            <img class="spectrogram-preview-img" 
                                 src="/api/tracks/${this.id}/spectrum" 
                                 alt="Spectrogram preview"
                                 data-track-id="${this.id}">
                            <div class="spectrogram-preview-overlay">
                                <span class="preview-icon">🔍</span>
                                <span class="preview-text">Click to view</span>
                            </div>
                        </div>
                    </div>
                </div>
                
                <audio class="track-audio" 
                       src="/api/tracks/${this.id}/play" 
                       preload="metadata"
                       data-track-id="${this.id}"></audio>
            </div>
        `;
    }
    
    
    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }
}

// Track Manager
class TrackManager {
    constructor() {
        this.tracks = [];
        this.currentPlayingTrack = null;
    }
    
    async loadTracks() {
        try {
            const response = await fetch('/api/tracks');
            const data = await response.json();
            
            if (response.ok) {
                this.tracks = data.tracks || [];
                console.log('Loaded tracks:', this.tracks.length);
                this.renderTracks();
            } else {
                console.error('Error loading tracks:', data.error);
                // Show error in UI
                const container = document.getElementById('tracks-container');
                container.innerHTML = `<div class="tracks-empty"><p style="color: var(--error-color);">Error loading tracks: ${data.error}</p></div>`;
            }
        } catch (error) {
            console.error('Error loading tracks:', error);
            const container = document.getElementById('tracks-container');
            container.innerHTML = `<div class="tracks-empty"><p style="color: var(--error-color);">Error loading tracks: ${error.message}</p></div>`;
        }
    }
    
    renderTracks() {
        const container = document.getElementById('tracks-container');
        
        if (!container) {
            console.error('Tracks container not found');
            return;
        }
        
        if (this.tracks.length === 0) {
            container.innerHTML = '<div class="tracks-empty"><p>No tracks yet. Upload or generate a track to get started!</p></div>';
            return;
        }
        
        console.log('Rendering', this.tracks.length, 'tracks');
        
        container.innerHTML = this.tracks.map(track => {
            const trackCard = new TrackCard(track);
            return trackCard.render();
        }).join('');
        
        // Attach event listeners
        this.attachEventListeners();
    }
    
    attachEventListeners() {
        // Play/Pause/Stop buttons
        document.querySelectorAll('.btn-transport').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const trackId = btn.dataset.trackId;
                const action = btn.dataset.action;
                this.handleTransportAction(trackId, action);
            });
        });
        
        // Volume sliders
        document.querySelectorAll('.volume-slider').forEach(slider => {
            slider.addEventListener('input', (e) => {
                const trackId = slider.dataset.trackId;
                const volume = parseFloat(slider.value);
                this.setTrackVolume(trackId, volume);
            });
        });
        
        // Action buttons
        document.querySelectorAll('.btn-action').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const trackId = btn.dataset.trackId;
                const action = btn.dataset.action;
                this.handleAction(trackId, action);
            });
        });
        
        // Spectrogram preview click
        document.querySelectorAll('.spectrogram-preview').forEach(preview => {
            preview.addEventListener('click', (e) => {
                const trackId = preview.dataset.trackId;
                if (window.AppState.spectrogramModal) {
                    window.AppState.spectrogramModal.open(trackId);
                }
            });
        });
        
        // Audio element events
        document.querySelectorAll('.track-audio').forEach(audio => {
            const trackId = audio.dataset.trackId;
            
            audio.addEventListener('play', () => {
                this.setPlayingState(trackId, true);
            });
            
            audio.addEventListener('pause', () => {
                this.setPlayingState(trackId, false);
            });
            
            audio.addEventListener('ended', () => {
                this.setPlayingState(trackId, false);
            });
        });
    }
    
    handleTransportAction(trackId, action) {
        const audio = document.querySelector(`.track-audio[data-track-id="${trackId}"]`);
        const playBtn = document.querySelector(`.btn-play[data-track-id="${trackId}"]`);
        const pauseBtn = document.querySelector(`.btn-pause[data-track-id="${trackId}"]`);
        const trackCard = document.querySelector(`.track-card[data-track-id="${trackId}"]`);
        
        // Stop current playing track if different
        if (this.currentPlayingTrack && this.currentPlayingTrack !== trackId) {
            const currentAudio = document.querySelector(`.track-audio[data-track-id="${this.currentPlayingTrack}"]`);
            if (currentAudio) {
                currentAudio.pause();
                currentAudio.currentTime = 0;
            }
        }
        
        switch (action) {
            case 'play':
                audio.play();
                playBtn.style.display = 'none';
                pauseBtn.style.display = 'flex';
                this.currentPlayingTrack = trackId;
                trackCard.classList.add('playing');
                break;
            case 'pause':
                audio.pause();
                playBtn.style.display = 'flex';
                pauseBtn.style.display = 'none';
                trackCard.classList.remove('playing');
                break;
            case 'stop':
                audio.pause();
                audio.currentTime = 0;
                playBtn.style.display = 'flex';
                pauseBtn.style.display = 'none';
                trackCard.classList.remove('playing');
                this.currentPlayingTrack = null;
                break;
        }
    }
    
    setPlayingState(trackId, isPlaying) {
        const playBtn = document.querySelector(`.btn-play[data-track-id="${trackId}"]`);
        const pauseBtn = document.querySelector(`.btn-pause[data-track-id="${trackId}"]`);
        const trackCard = document.querySelector(`.track-card[data-track-id="${trackId}"]`);
        
        if (isPlaying) {
            playBtn.style.display = 'none';
            pauseBtn.style.display = 'flex';
            trackCard.classList.add('playing');
            this.currentPlayingTrack = trackId;
        } else {
            playBtn.style.display = 'flex';
            pauseBtn.style.display = 'none';
            trackCard.classList.remove('playing');
            if (this.currentPlayingTrack === trackId) {
                this.currentPlayingTrack = null;
            }
        }
    }
    
    setTrackVolume(trackId, volumeDb) {
        const audio = document.querySelector(`.track-audio[data-track-id="${trackId}"]`);
        const volumeDisplay = document.querySelector(`.volume-slider[data-track-id="${trackId}"]`).parentElement.querySelector('.volume-db');
        
        // Convert dB to linear gain
        const gain = Math.pow(10, volumeDb / 20);
        audio.volume = Math.max(0, Math.min(1, gain));
        
        // Update display
        volumeDisplay.textContent = volumeDb.toFixed(1);
    }
    
    handleAction(trackId, action) {
        switch (action) {
            case 'save':
                this.downloadTrack(trackId);
                break;
            case 'info':
                if (window.AppState.infoPanel) {
                    window.AppState.infoPanel.loadTrackInfo(trackId);
                }
                break;
            case 'edit-code':
                if (window.AppState.codeEditor) {
                    window.AppState.codeEditor.open(trackId);
                }
                break;
            case 'delete':
                this.deleteTrack(trackId);
                break;
        }
    }
    
    async deleteTrack(trackId) {
        if (!confirm(`Are you sure you want to delete this track?`)) {
            return;
        }
        
        try {
            const response = await fetch(`/api/tracks/${trackId}`, {
                method: 'DELETE'
            });
            
            const data = await response.json();
            
            if (response.ok) {
                // Remove from current playing if it's the one being deleted
                if (this.currentPlayingTrack === trackId) {
                    const audio = document.querySelector(`.track-audio[data-track-id="${trackId}"]`);
                    if (audio) {
                        audio.pause();
                    }
                    this.currentPlayingTrack = null;
                }
                
                // Refresh tracks list
                this.loadTracks();
            } else {
                alert(`Error deleting track: ${data.error}`);
            }
        } catch (error) {
            alert(`Error deleting track: ${error.message}`);
        }
    }
    
    async downloadTrack(trackId) {
        try {
            const response = await fetch(`/api/tracks/${trackId}/download`);
            if (response.ok) {
                const blob = await response.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                
                const track = this.tracks.find(t => t.id === trackId);
                a.download = track ? track.name : `track_${trackId}.wav`;
                
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
            }
        } catch (error) {
            console.error('Error downloading track:', error);
        }
    }
    
}

// Info Panel Class
class InfoPanel {
    constructor() {
        this.panel = document.getElementById('info-panel');
        this.toggleBtn = document.getElementById('info-toggle');
        this.closeBtn = document.getElementById('info-close');
        this.overlay = document.getElementById('info-overlay');
        this.isOpen = false;
        
        this.initializeEventListeners();
    }
    
    initializeEventListeners() {
        this.closeBtn.addEventListener('click', () => this.close());
        this.overlay.addEventListener('click', () => this.close());
        
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.isOpen) {
                this.close();
            }
        });
    }
    
    open() {
        this.panel.classList.add('open');
        this.overlay.classList.add('active');
        this.isOpen = true;
    }
    
    close() {
        this.panel.classList.remove('open');
        this.overlay.classList.remove('active');
        this.isOpen = false;
    }
    
    async loadTrackInfo(trackId) {
        try {
            // Load track info
            const trackResponse = await fetch(`/api/tracks/${trackId}`);
            const trackData = await trackResponse.json();
            
            if (!trackResponse.ok) {
                throw new Error(trackData.error || 'Track not found');
            }
            
            // Update panel content
            document.getElementById('info-panel-title').textContent = trackData.name;
            document.getElementById('info-duration').textContent = this.formatTime(trackData.duration);
            document.getElementById('info-sample-rate').textContent = `${trackData.sample_rate} Hz`;
            document.getElementById('info-format').textContent = trackData.format;
            document.getElementById('info-channels').textContent = trackData.channels;
            
            // Load spectrum image
            const spectrumImg = document.getElementById('spectrum-image');
            spectrumImg.src = `/api/tracks/${trackId}/spectrum/full`;
            
            // Load frequency analysis
            try {
                const freqResponse = await fetch(`/api/tracks/${trackId}/frequency-analysis`);
                const freqData = await freqResponse.json();
                
                if (freqResponse.ok) {
                    document.getElementById('info-peak-freq').textContent = `${freqData.peak_frequency.toFixed(1)} Hz`;
                    document.getElementById('info-freq-range').textContent = 
                        `${freqData.frequency_range.min.toFixed(0)} Hz - ${freqData.frequency_range.max.toFixed(0)} Hz`;
                    document.getElementById('info-rms').textContent = freqData.rms_level.toFixed(4);
                }
            } catch (error) {
                console.error('Error loading frequency analysis:', error);
            }
            
            // Open panel if not already open
            if (!this.isOpen) {
                this.open();
            }
        } catch (error) {
            console.error('Error loading track info:', error);
        }
    }
    
    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }
}

// Spectrogram Modal Class - Native JS Spectrogram Generation
class SpectrogramModal {
    constructor() {
        this.modal = document.getElementById('spectrogram-modal');
        this.closeBtn = document.getElementById('spectrogram-modal-close');
        this.overlay = this.modal.querySelector('.modal-overlay');
        this.container = document.getElementById('spectrogram-wavesurfer-container');
        this.currentTrackId = null;
        this.trackDuration = 0;
        this.maxDuration = 0; // Max duration across all tracks for alignment
        this.zoomLevel = 1;
        this.canvas = null;
        this.ctx = null;
        this.panX = 0;
        this.panY = 0;
        this.isDragging = false;
        this.spectrogramData = null; // Native spectrogram data
        this.audioBuffer = null;
        this.audioContext = null;
        
        this.initializeEventListeners();
    }
    
    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }
    
    async updateMaxDuration() {
        // Get max duration from all tracks
        try {
            const response = await fetch('/api/tracks');
            const data = await response.json();
            if (response.ok && data.tracks && data.tracks.length > 0) {
                this.maxDuration = Math.max(...data.tracks.map(t => t.duration || 0), 0);
            }
        } catch (error) {
            console.error('Error getting max duration:', error);
        }
    }
    
    initializeEventListeners() {
        this.closeBtn.addEventListener('click', () => this.close());
        this.overlay.addEventListener('click', () => this.close());
        
        document.getElementById('zoom-in-btn').addEventListener('click', () => this.zoomIn());
        document.getElementById('zoom-out-btn').addEventListener('click', () => this.zoomOut());
        document.getElementById('reset-zoom-btn').addEventListener('click', () => this.resetZoom());
        
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.modal.classList.contains('open')) {
                this.close();
            }
        });
    }
    
    async open(trackId) {
        this.currentTrackId = trackId;
        
        // Update max duration for alignment
        await this.updateMaxDuration();
        
        // Load track info (name and duration)
        try {
            const response = await fetch(`/api/tracks/${trackId}`);
            const data = await response.json();
            if (response.ok) {
                document.getElementById('spectrogram-modal-track-name').textContent = data.name;
                this.trackDuration = data.duration || 0;
            }
        } catch (error) {
            console.error('Error loading track info:', error);
        }
        
        this.modal.classList.add('open');
        document.body.style.overflow = 'hidden';
        
        // Initialize or update WaveSurfer
        await this.initWaveSurfer(trackId);
    }
    
    async initWaveSurfer(trackId) {
        this.currentTrackId = trackId;
        
        // Clear container and show loading
        this.container.innerHTML = '<div style="display: flex; align-items: center; justify-content: center; height: 100%; color: white;">Generating spectrogram...</div>';
        
        // Create canvas
        const canvas = document.createElement('canvas');
        canvas.id = 'spectrogram-canvas';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.cursor = 'move';
        
        // Set high resolution canvas (2x for retina displays)
        const dpr = window.devicePixelRatio || 1;
        const containerWidth = this.container.offsetWidth;
        const containerHeight = 600;
        
        canvas.width = containerWidth * dpr;
        canvas.height = containerHeight * dpr;
        canvas.style.width = containerWidth + 'px';
        canvas.style.height = containerHeight + 'px';
        
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        
        this.canvas = canvas;
        this.ctx = ctx;
        
        // Initialize pan
        this.panX = 0;
        this.panY = 0;
        this.isDragging = false;
        this.lastMouseX = 0;
        this.lastMouseY = 0;
        this.audioContext = null;
        this.audioBuffer = null;
        this.spectrogramData = null;
        
        // Mouse events for panning
        canvas.addEventListener('mousedown', (e) => {
            e.preventDefault();
            this.isDragging = true;
            const rect = canvas.getBoundingClientRect();
            this.lastMouseX = e.clientX - rect.left;
            this.lastMouseY = e.clientY - rect.top;
            canvas.style.cursor = 'grabbing';
        });
        
        canvas.addEventListener('mousemove', (e) => {
            if (this.isDragging && this.spectrogramData) {
                const rect = canvas.getBoundingClientRect();
                const deltaX = (e.clientX - rect.left) - this.lastMouseX;
                const deltaY = (e.clientY - rect.top) - this.lastMouseY;
                this.panX += deltaX;
                this.panY += deltaY;
                this.lastMouseX = e.clientX - rect.left;
                this.lastMouseY = e.clientY - rect.top;
                this.drawSpectrogram();
            }
        });
        
        canvas.addEventListener('mouseup', () => {
            this.isDragging = false;
            canvas.style.cursor = 'move';
        });
        
        canvas.addEventListener('mouseleave', () => {
            this.isDragging = false;
            canvas.style.cursor = 'move';
        });
        
        // Load audio and generate spectrogram
        try {
            await this.loadAndGenerateSpectrogram(trackId, canvas, ctx);
        } catch (error) {
            console.error('Error generating spectrogram:', error);
            this.container.innerHTML = '<div style="display: flex; align-items: center; justify-content: center; height: 100%; color: #f48771;">Error loading spectrogram. Please try again.</div>';
        }
    }
    
    async loadAndGenerateSpectrogram(trackId, canvas, ctx) {
        try {
            console.log('Loading audio for track:', trackId);
            
            // Load audio file
            const audioUrl = `/api/tracks/${trackId}/play`;
            const response = await fetch(audioUrl);
            
            if (!response.ok) {
                throw new Error(`Failed to load audio: ${response.status}`);
            }
            
            const arrayBuffer = await response.arrayBuffer();
            console.log('Audio loaded, size:', arrayBuffer.byteLength);
            
            // Create audio context
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
            console.log('Audio decoded:', {
                duration: this.audioBuffer.duration,
                sampleRate: this.audioBuffer.sampleRate,
                channels: this.audioBuffer.numberOfChannels
            });
            
            // Generate spectrogram data
            console.log('Generating spectrogram data...');
            this.spectrogramData = this.generateSpectrogramData(this.audioBuffer);
            console.log('Spectrogram data generated:', {
                numFrames: this.spectrogramData.numFrames,
                numBins: this.spectrogramData.numBins
            });
            
            // Draw spectrogram
            this.container.innerHTML = '';
            this.container.appendChild(canvas);
            this.drawSpectrogram();
            
            // Reset zoom to fit
            this.resetZoom();
            console.log('Spectrogram rendered successfully');
        } catch (error) {
            console.error('Error in loadAndGenerateSpectrogram:', error);
            throw error;
        }
    }
    
    generateSpectrogramData(audioBuffer) {
        const sampleRate = audioBuffer.sampleRate;
        const duration = audioBuffer.duration;
        const channelData = audioBuffer.getChannelData(0); // Use first channel
        
        // Parameters for spectrogram
        const fftSize = 2048;
        const hopSize = 512;
        const windowSize = fftSize;
        
        // Calculate number of time frames
        const numFrames = Math.floor((channelData.length - windowSize) / hopSize) + 1;
        
        // Frequency bins (only up to 8kHz for audible range)
        const numBins = fftSize / 2;
        const maxFreq = 8000;
        const maxBin = Math.floor((maxFreq / (sampleRate / 2)) * numBins);
        
        // Create spectrogram data array
        const spectrogram = [];
        const window = this.createHannWindow(windowSize);
        
        for (let i = 0; i < numFrames; i++) {
            const frameStart = i * hopSize;
            const frame = new Float32Array(windowSize);
            
            // Extract frame and apply window
            for (let j = 0; j < windowSize; j++) {
                const idx = frameStart + j;
                frame[j] = idx < channelData.length ? channelData[idx] * window[j] : 0;
            }
            
            // Perform FFT
            const fft = this.fft(frame, fftSize);
            
            // Convert to magnitude and store (only up to maxFreq)
            const magnitudes = [];
            for (let k = 0; k <= maxBin; k++) {
                const real = fft[k * 2];
                const imag = fft[k * 2 + 1];
                const magnitude = Math.sqrt(real * real + imag * imag);
                magnitudes.push(magnitude);
            }
            spectrogram.push(magnitudes);
        }
        
        return {
            data: spectrogram,
            numFrames: numFrames,
            numBins: maxBin + 1,
            sampleRate: sampleRate,
            duration: duration,
            hopSize: hopSize,
            maxFreq: maxFreq
        };
    }
    
    createHannWindow(size) {
        const window = new Float32Array(size);
        for (let i = 0; i < size; i++) {
            window[i] = 0.5 * (1 - Math.cos(2 * Math.PI * i / (size - 1)));
        }
        return window;
    }
    
    fft(input, size) {
        // Efficient iterative FFT implementation
        const output = new Float32Array(size * 2);
        
        // Copy input (real part, imag part is 0)
        for (let i = 0; i < size && i < input.length; i++) {
            output[i * 2] = input[i];
            output[i * 2 + 1] = 0;
        }
        
        // Bit-reverse permutation
        let j = 0;
        for (let i = 1; i < size; i++) {
            let bit = size >> 1;
            for (; j & bit; bit >>= 1) {
                j ^= bit;
            }
            j ^= bit;
            
            if (i < j) {
                const tempReal = output[i * 2];
                const tempImag = output[i * 2 + 1];
                output[i * 2] = output[j * 2];
                output[i * 2 + 1] = output[j * 2 + 1];
                output[j * 2] = tempReal;
                output[j * 2 + 1] = tempImag;
            }
        }
        
        // Iterative FFT
        for (let len = 2; len <= size; len <<= 1) {
            const angle = -2 * Math.PI / len;
            const wlenReal = Math.cos(angle);
            const wlenImag = Math.sin(angle);
            
            for (let i = 0; i < size; i += len) {
                let wReal = 1;
                let wImag = 0;
                
                for (let j = 0; j < len / 2; j++) {
                    const uReal = output[(i + j) * 2];
                    const uImag = output[(i + j) * 2 + 1];
                    const vReal = output[(i + j + len / 2) * 2] * wReal - output[(i + j + len / 2) * 2 + 1] * wImag;
                    const vImag = output[(i + j + len / 2) * 2] * wImag + output[(i + j + len / 2) * 2 + 1] * wReal;
                    
                    output[(i + j) * 2] = uReal + vReal;
                    output[(i + j) * 2 + 1] = uImag + vImag;
                    output[(i + j + len / 2) * 2] = uReal - vReal;
                    output[(i + j + len / 2) * 2 + 1] = uImag - vImag;
                    
                    const nextWReal = wReal * wlenReal - wImag * wlenImag;
                    const nextWImag = wReal * wlenImag + wImag * wlenReal;
                    wReal = nextWReal;
                    wImag = nextWImag;
                }
            }
        }
        
        return output;
    }
    
    drawSpectrogram() {
        if (!this.spectrogramData || !this.ctx || !this.canvas) return;
        
        const dpr = window.devicePixelRatio || 1;
        const width = this.canvas.width / dpr;
        const height = this.canvas.height / dpr;
        
        this.ctx.clearRect(0, 0, width, height);
        this.ctx.fillStyle = '#000';
        this.ctx.fillRect(0, 0, width, height);
        
        const { data, numFrames, numBins, duration, maxFreq } = this.spectrogramData;
        const timeRange = this.maxDuration || duration;
        const trackDuration = this.trackDuration || duration;
        
        // Calculate visible range based on zoom and pan
        const padding = 60;
        const drawAreaWidth = width - padding * 2;
        const drawAreaHeight = height - padding - 30; // 30 for X-axis, padding for Y-axis
        
        // Calculate scale factors
        const timeScale = drawAreaWidth / timeRange; // Pixels per second
        const freqScale = drawAreaHeight / maxFreq; // Pixels per Hz
        
        // Calculate which part of spectrogram to draw
        const startTime = Math.max(0, -this.panX / (timeScale * this.zoomLevel));
        const endTime = Math.min(timeRange, startTime + (drawAreaWidth / (timeScale * this.zoomLevel)));
        
        const startFreq = Math.max(0, -this.panY / (freqScale * this.zoomLevel));
        const endFreq = Math.min(maxFreq, startFreq + (drawAreaHeight / (freqScale * this.zoomLevel)));
        
        // Find max magnitude for normalization
        let maxMagnitude = 0;
        const startFrame = Math.floor((startTime / duration) * numFrames);
        const endFrame = Math.ceil((endTime / duration) * numFrames);
        const startBin = Math.floor((startFreq / maxFreq) * numBins);
        const endBin = Math.ceil((endFreq / maxFreq) * numBins);
        
        for (let i = startFrame; i < endFrame && i < numFrames; i++) {
            if (data[i]) {
                for (let j = startBin; j < endBin && j < numBins; j++) {
                    if (data[i][j]) {
                        maxMagnitude = Math.max(maxMagnitude, data[i][j]);
                    }
                }
            }
        }
        
        // Draw spectrogram
        const pixelWidth = (timeScale * this.zoomLevel) * (duration / numFrames);
        const pixelHeight = (freqScale * this.zoomLevel) * (maxFreq / numBins);
        
        for (let i = startFrame; i < endFrame && i < numFrames; i++) {
            if (data[i]) {
                const time = (i / numFrames) * duration;
                // Only draw if within track duration
                if (time <= trackDuration) {
                    const x = padding + (time * timeScale * this.zoomLevel) + this.panX;
                    
                    for (let j = startBin; j < endBin && j < numBins; j++) {
                        if (data[i][j]) {
                            const freq = (j / numBins) * maxFreq;
                            const y = padding + drawAreaHeight - (freq * freqScale * this.zoomLevel) - this.panY;
                            
                            const magnitude = data[i][j];
                            const normalized = Math.log10(1 + magnitude / maxMagnitude * 9); // Log scale
                            
                            // Color mapping (similar to librosa's default)
                            const hue = (1 - normalized) * 240; // Blue to red
                            const saturation = 0.8;
                            const lightness = 0.3 + normalized * 0.5;
                            
                            this.ctx.fillStyle = `hsl(${hue}, ${saturation * 100}%, ${lightness * 100}%)`;
                            this.ctx.fillRect(x, y, Math.max(1, pixelWidth), Math.max(1, pixelHeight));
                        }
                    }
                }
            }
        }
        
        // Fill black area after track ends
        if (trackDuration < timeRange) {
            const trackEndX = padding + (trackDuration * timeScale * this.zoomLevel) + this.panX;
            const maxEndX = padding + (timeRange * timeScale * this.zoomLevel) + this.panX;
            this.ctx.fillStyle = '#000';
            this.ctx.fillRect(trackEndX, padding, maxEndX - trackEndX, drawAreaHeight);
        }
        
        // Draw axes
        this.drawAxes();
    }
    
    drawAxes() {
        if (!this.ctx || !this.canvas) return;
        
        const dpr = window.devicePixelRatio || 1;
        const width = this.canvas.width / dpr;
        const height = this.canvas.height / dpr;
        
        const padding = 60; // Space for axis labels
        const axisColor = '#888';
        const labelColor = '#ccc';
        const fontSize = 12;
        const axisLabelFontSize = fontSize + 2;
        
        this.ctx.strokeStyle = axisColor;
        this.ctx.lineWidth = 1;
        this.ctx.font = `${fontSize}px 'Courier New', monospace`;
        this.ctx.fillStyle = labelColor;
        this.ctx.textBaseline = 'middle';
        
        // Use max duration for alignment across all tracks
        const timeRange = this.maxDuration || this.trackDuration || 1;
        const maxFreq = this.spectrogramData ? this.spectrogramData.maxFreq : 8000;
        
        // X-axis (Time) - always draw at bottom of canvas for visibility
        const axisY = height - 30;
        const axisStartX = padding;
        const axisEndX = width - 10;
        const axisWidth = axisEndX - axisStartX;
        
        // Draw X-axis line
        this.ctx.beginPath();
        this.ctx.moveTo(axisStartX, axisY);
        this.ctx.lineTo(axisEndX, axisY);
        this.ctx.stroke();
        
        // Time labels (8 divisions) - use aligned time range
        const numLabels = 8;
        for (let i = 0; i <= numLabels; i++) {
            const x = axisStartX + (axisWidth * i / numLabels);
            
            // Draw tick
            this.ctx.beginPath();
            this.ctx.moveTo(x, axisY);
            this.ctx.lineTo(x, axisY + 5);
            this.ctx.stroke();
            
            // Time label - use aligned time range
            const time = (timeRange * i / numLabels);
            const timeLabel = this.formatTime(time);
            this.ctx.textAlign = 'center';
            this.ctx.fillText(timeLabel, x, axisY + 20);
        }
        
        // X-axis label
        this.ctx.textAlign = 'left';
        this.ctx.font = `${axisLabelFontSize}px 'Courier New', monospace`;
        this.ctx.fillText('Time', width - 80, axisY + 20);
        
        // Y-axis (Frequency) - on left side of canvas
        const axisX = padding;
        const axisStartY = padding;
        const axisEndY = height - 30;
        const axisHeight = axisEndY - axisStartY;
        
        // Draw Y-axis line
        this.ctx.beginPath();
        this.ctx.moveTo(axisX, axisStartY);
        this.ctx.lineTo(axisX, axisEndY);
        this.ctx.stroke();
        
        // Frequency labels (8 divisions, 0-maxFreq Hz)
        for (let i = 0; i <= numLabels; i++) {
            const y = axisEndY - (axisHeight * i / numLabels);
            
            // Draw tick
            this.ctx.beginPath();
            this.ctx.moveTo(axisX, y);
            this.ctx.lineTo(axisX - 5, y);
            this.ctx.stroke();
            
            // Frequency label
            const freq = (maxFreq * i / numLabels);
            this.ctx.textAlign = 'right';
            this.ctx.fillText(`${freq} Hz`, axisX - 10, y);
        }
        
        // Y-axis label
        this.ctx.save();
        this.ctx.translate(20, height / 2);
        this.ctx.rotate(-Math.PI / 2);
        this.ctx.textAlign = 'center';
        this.ctx.font = `${axisLabelFontSize}px 'Courier New', monospace`;
        this.ctx.fillText('Frequency (Hz)', 0, 0);
        this.ctx.restore();
    }
    
    zoomIn() {
        this.zoomLevel = Math.min(this.zoomLevel * 1.5, 10);
        if (this.spectrogramData && this.ctx && this.canvas) {
            this.drawSpectrogram();
        }
        this.updateZoomDisplay();
    }
    
    zoomOut() {
        this.zoomLevel = Math.max(this.zoomLevel / 1.5, 0.1);
        if (this.spectrogramData && this.ctx && this.canvas) {
            this.drawSpectrogram();
        }
        this.updateZoomDisplay();
    }
    
    resetZoom() {
        // Reset to fit full time range in canvas (100% = full view)
        if (this.spectrogramData && this.canvas) {
            const dpr = window.devicePixelRatio || 1;
            const width = this.canvas.width / dpr;
            const height = this.canvas.height / dpr;
            
            const timeRange = this.maxDuration || this.trackDuration || 1;
            const maxFreq = this.spectrogramData.maxFreq;
            const padding = 60;
            
            const drawAreaWidth = width - padding * 2;
            const drawAreaHeight = height - padding - 30;
            
            const scaleX = drawAreaWidth / timeRange;
            const scaleY = drawAreaHeight / maxFreq;
            this.zoomLevel = Math.min(scaleX, scaleY) * 0.95; // 0.95 for some padding
        } else {
            this.zoomLevel = 1;
        }
        this.panX = 0;
        this.panY = 0;
        if (this.spectrogramData && this.ctx && this.canvas) {
            this.drawSpectrogram();
        }
        this.updateZoomDisplay();
    }
    
    updateZoomDisplay() {
        document.getElementById('zoom-level').textContent = `${Math.round(this.zoomLevel * 100)}%`;
    }
    
    close() {
        this.modal.classList.remove('open');
        document.body.style.overflow = '';
    }
}

// Code Editor Modal Class
class CodeEditorModal {
    constructor() {
        this.modal = document.getElementById('code-editor-modal');
        this.closeBtn = document.getElementById('modal-close');
        this.overlay = this.modal.querySelector('.modal-overlay');
        this.editor = document.getElementById('code-editor');
        this.currentTrackId = null;
        
        this.initializeEventListeners();
    }
    
    initializeEventListeners() {
        this.closeBtn.addEventListener('click', () => this.close());
        this.overlay.addEventListener('click', () => this.close());
        
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.modal.classList.contains('open')) {
                this.close();
            }
        });
        
        document.getElementById('run-code-btn').addEventListener('click', () => this.runCode());
        document.getElementById('save-code-btn').addEventListener('click', () => this.saveCode());
        document.getElementById('load-template-btn').addEventListener('click', () => this.loadTemplate());
        document.getElementById('clear-console-btn').addEventListener('click', () => this.clearConsole());
    }
    
    async open(trackId) {
        this.currentTrackId = trackId;
        
        // Load track name
        try {
            const response = await fetch(`/api/tracks/${trackId}`);
            const data = await response.json();
            if (response.ok) {
                document.getElementById('modal-track-name').textContent = data.name;
            }
        } catch (error) {
            console.error('Error loading track name:', error);
        }
        
        // Load existing code or default template
        try {
            const codeResponse = await fetch(`/api/tracks/${trackId}/code`);
            const codeData = await codeResponse.json();
            
            if (codeResponse.ok && codeData.code) {
                this.setCode(codeData.code);
            } else {
                this.loadDefaultTemplate();
            }
        } catch (error) {
            this.loadDefaultTemplate();
        }
        
        this.modal.classList.add('open');
        document.body.style.overflow = 'hidden';
        
        // Focus editor
        setTimeout(() => this.editor.focus(), 100);
    }
    
    close() {
        this.modal.classList.remove('open');
        document.body.style.overflow = '';
    }
    
    getCode() {
        return this.editor.value;
    }
    
    setCode(code) {
        this.editor.value = code;
    }
    
    loadDefaultTemplate() {
        const defaultCode = `import numpy as np
from scipy.io import wavfile

def generate_track(filename, sample_rate=44100, duration=6.0):
    t = np.linspace(0, duration, int(sample_rate * duration), False)
    
    # Your code here
    frequency = 220
    wave = np.sin(2 * np.pi * frequency * t)
    
    # Normalize and save
    wave /= np.max(np.abs(wave))
    wavfile.write(filename, sample_rate, (wave * 32767).astype(np.int16))
    print(f"Track generated: {filename}")

# Generate the track
generate_track('output.wav')
`;
        this.setCode(defaultCode);
    }
    
    async loadTemplate() {
        const templateSelect = document.getElementById('template-select');
        const templateName = templateSelect.value;
        
        if (!templateName) {
            this.addConsoleMessage('Please select a template', 'warning');
            return;
        }
        
        try {
            const response = await fetch(`/api/editor/templates/${templateName}`);
            const data = await response.json();
            
            if (response.ok) {
                this.setCode(data.code);
                this.addConsoleMessage(`Template "${templateName}" loaded`, 'success');
            } else {
                this.addConsoleMessage(`Error: ${data.error}`, 'error');
            }
        } catch (error) {
            this.addConsoleMessage(`Error loading template: ${error.message}`, 'error');
        }
    }
    
    async runCode() {
        const code = this.getCode();
        if (!code.trim()) {
            this.addConsoleMessage('No code to execute', 'warning');
            return;
        }
        
        const runBtn = document.getElementById('run-code-btn');
        runBtn.disabled = true;
        runBtn.textContent = '⏳ Running...';
        
        this.addConsoleMessage('Executing code...', 'info');
        
        try {
            const response = await fetch('/api/editor/execute', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    track_id: this.currentTrackId,
                    code: code
                })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                this.addConsoleMessage('Code executed successfully', 'success');
                if (data.stdout) {
                    this.addConsoleMessage(data.stdout, 'info');
                }
                if (data.message) {
                    this.addConsoleMessage(data.message, 'success');
                }
                
                // Refresh tracks list
                if (window.AppState.trackManager) {
                    window.AppState.trackManager.loadTracks();
                }
            } else {
                this.addConsoleMessage(`Error: ${data.error}`, 'error');
                if (data.stderr) {
                    this.addConsoleMessage(data.stderr, 'error');
                }
            }
        } catch (error) {
            this.addConsoleMessage(`Error: ${error.message}`, 'error');
        } finally {
            runBtn.disabled = false;
            runBtn.textContent = '▶ Run Code';
        }
    }
    
    async saveCode() {
        const code = this.getCode();
        
        try {
            const response = await fetch(`/api/tracks/${this.currentTrackId}/code`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ code: code })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                this.addConsoleMessage('Code saved successfully', 'success');
            } else {
                this.addConsoleMessage(`Error saving code: ${data.error}`, 'error');
            }
        } catch (error) {
            this.addConsoleMessage(`Error: ${error.message}`, 'error');
        }
    }
    
    addConsoleMessage(message, type = 'info') {
        const console = document.getElementById('console-output');
        const messageDiv = document.createElement('div');
        messageDiv.className = `console-message ${type}`;
        messageDiv.textContent = `> ${message}`;
        console.appendChild(messageDiv);
        console.scrollTop = console.scrollHeight;
    }
    
    clearConsole() {
        const console = document.getElementById('console-output');
        console.innerHTML = '<div class="console-message info">Ready to execute code...</div>';
    }
}

// Tab Manager
class TabManager {
    constructor() {
        this.tabs = document.querySelectorAll('.tab-btn');
        this.tabContents = document.querySelectorAll('.tab-content');
        
        this.initializeTabs();
    }
    
    initializeTabs() {
        this.tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                const targetTab = tab.dataset.tab;
                this.switchTab(targetTab);
            });
        });
    }
    
    switchTab(tabName) {
        // Update tab buttons
        this.tabs.forEach(tab => {
            if (tab.dataset.tab === tabName) {
                tab.classList.add('active');
            } else {
                tab.classList.remove('active');
            }
        });
        
        // Update tab content
        this.tabContents.forEach(content => {
            if (content.id === `${tabName}-tab`) {
                content.classList.add('active');
            } else {
                content.classList.remove('active');
            }
        });
    }
}

// Add Track Handler
class AddTrackHandler {
    constructor() {
        this.uploadArea = document.getElementById('add-track-upload-area');
        this.fileInput = document.getElementById('add-track-file-input');
        this.statusDiv = document.getElementById('add-track-status');
        
        this.initializeEventListeners();
    }
    
    initializeEventListeners() {
        this.uploadArea.addEventListener('click', () => this.fileInput.click());
        this.uploadArea.addEventListener('dragover', this.handleDragOver.bind(this));
        this.uploadArea.addEventListener('dragleave', this.handleDragLeave.bind(this));
        this.uploadArea.addEventListener('drop', this.handleDrop.bind(this));
        this.fileInput.addEventListener('change', this.handleFileSelect.bind(this));
    }
    
    handleDragOver(e) {
        e.preventDefault();
        this.uploadArea.classList.add('dragover');
    }
    
    handleDragLeave(e) {
        e.preventDefault();
        this.uploadArea.classList.remove('dragover');
    }
    
    handleDrop(e) {
        e.preventDefault();
        this.uploadArea.classList.remove('dragover');
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            this.processFile(files[0]);
        }
    }
    
    handleFileSelect(e) {
        const file = e.target.files[0];
        if (file) {
            this.processFile(file);
        }
    }
    
    async processFile(file) {
        const formData = new FormData();
        formData.append('file', file);
        
        this.showStatus('Uploading file...', 'info');
        
        try {
            const response = await fetch('/api/tracks', {
                method: 'POST',
                body: formData
            });
            
            const data = await response.json();
            
            console.log('Add track response:', response.status, data);
            
            if (response.ok) {
                this.showStatus('Track added successfully!', 'success');
                this.fileInput.value = '';
                
                // Small delay to ensure backend has saved the track
                setTimeout(() => {
                    // Refresh tracks list
                    if (window.AppState && window.AppState.trackManager) {
                        console.log('Refreshing tracks list...');
                        window.AppState.trackManager.loadTracks();
                    } else {
                        console.error('TrackManager not available in AppState:', window.AppState);
                    }
                }, 500);
            } else {
                this.showStatus(`Error: ${data.error || 'Unknown error'}`, 'error');
                console.error('Error adding track:', data);
            }
        } catch (error) {
            this.showStatus(`Error: ${error.message}`, 'error');
        }
    }
    
    showStatus(message, type) {
        this.statusDiv.textContent = message;
        this.statusDiv.className = `status-message ${type}`;
        this.statusDiv.classList.remove('hidden');
        
        if (type === 'success') {
            setTimeout(() => {
                this.statusDiv.classList.add('hidden');
            }, 3000);
        }
    }
}

// Initialize application
document.addEventListener('DOMContentLoaded', () => {
    // Initialize components in order
    window.AppState = window.AppState || {};
    window.AppState.trackManager = new TrackManager();
    window.AppState.infoPanel = new InfoPanel();
    window.AppState.codeEditor = new CodeEditorModal();
    window.AppState.spectrogramModal = new SpectrogramModal();
    window.AppState.tabManager = new TabManager();
    window.AppState.addTrackHandler = new AddTrackHandler();
    
    console.log('App initialized, AppState:', window.AppState);
    
    // Load tracks
    window.AppState.trackManager.loadTracks();
    
    // Refresh button
    const refreshBtn = document.getElementById('refresh-tracks-btn');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
            console.log('Manual refresh triggered');
            window.AppState.trackManager.loadTracks();
        });
    }
});


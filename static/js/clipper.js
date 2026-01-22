/**
 * Audio Clipper - JavaScript
 * Handles file upload, audio playback, range selection, and clipping
 */

class AudioClipper {
    constructor() {
        this.fileId = null;
        this.audioDuration = 0;
        this.startTime = 0;
        this.endTime = 0;
        this.outputId = null;
        this.apiPrefix = '/clipper/api';
        
        this.initializeElements();
        this.attachEventListeners();
    }

    initializeElements() {
        // Upload elements
        this.uploadArea = document.getElementById('upload-area');
        this.fileInput = document.getElementById('file-input');
        this.fileInfo = document.getElementById('file-info');
        
        // Player elements
        this.playerSection = document.getElementById('player-section');
        this.audioPlayer = document.getElementById('audio-player');
        this.currentTimeDisplay = document.getElementById('current-time');
        this.totalTimeDisplay = document.getElementById('total-time');
        
        // Range selector elements
        this.startTimeInput = document.getElementById('start-time');
        this.endTimeInput = document.getElementById('end-time');
        this.setStartBtn = document.getElementById('set-start-btn');
        this.setEndBtn = document.getElementById('set-end-btn');
        
        // Range visualization elements
        this.rangeFill = document.getElementById('range-fill');
        this.startHandle = document.getElementById('start-handle');
        this.endHandle = document.getElementById('end-handle');
        this.rangeBar = document.querySelector('.range-bar');
        this.rangeStartLabel = document.getElementById('range-start-label');
        this.rangeEndLabel = document.getElementById('range-end-label');
        
        // Clip elements
        this.clipSection = document.getElementById('clip-section');
        this.clipBtn = document.getElementById('clip-btn');
        this.clipStatus = document.getElementById('clip-status');
        
        // Download elements
        this.downloadSection = document.getElementById('download-section');
        this.downloadBtn = document.getElementById('download-btn');
        this.downloadInfo = document.getElementById('download-info');
        
        // Check if elements exist before attaching listeners
        if (!this.uploadArea || !this.fileInput) {
            console.warn('Clipper elements not found - clipper tab may not be active');
            return false;
        }
        return true;
    }

    attachEventListeners() {
        // Check if elements exist
        if (!this.uploadArea || !this.fileInput) return;
        
        // File upload
        this.uploadArea.addEventListener('click', () => this.fileInput.click());
        this.uploadArea.addEventListener('dragover', this.handleDragOver.bind(this));
        this.uploadArea.addEventListener('dragleave', this.handleDragLeave.bind(this));
        this.uploadArea.addEventListener('drop', this.handleDrop.bind(this));
        this.fileInput.addEventListener('change', this.handleFileSelect.bind(this));
        
        // Audio player
        if (this.audioPlayer) {
            this.audioPlayer.addEventListener('loadedmetadata', this.handleAudioLoaded.bind(this));
            this.audioPlayer.addEventListener('timeupdate', this.handleTimeUpdate.bind(this));
        }
        
        // Range selection
        if (this.startTimeInput) {
            this.startTimeInput.addEventListener('input', this.handleStartTimeChange.bind(this));
        }
        if (this.endTimeInput) {
            this.endTimeInput.addEventListener('input', this.handleEndTimeChange.bind(this));
        }
        if (this.setStartBtn) {
            this.setStartBtn.addEventListener('click', this.setStartFromCurrent.bind(this));
        }
        if (this.setEndBtn) {
            this.setEndBtn.addEventListener('click', this.setEndFromCurrent.bind(this));
        }
        
        // Range visualization
        if (this.rangeBar) {
            this.rangeBar.addEventListener('click', this.handleRangeBarClick.bind(this));
        }
        if (this.startHandle) {
            this.startHandle.addEventListener('mousedown', (e) => this.startDrag(e, 'start'));
        }
        if (this.endHandle) {
            this.endHandle.addEventListener('mousedown', (e) => this.startDrag(e, 'end'));
        }
        
        // Clip button
        if (this.clipBtn) {
            this.clipBtn.addEventListener('click', this.clipAudio.bind(this));
        }
        
        // Download button
        if (this.downloadBtn) {
            this.downloadBtn.addEventListener('click', this.downloadFile.bind(this));
        }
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
        // Check file size (500MB limit)
        const maxSize = 500 * 1024 * 1024;
        if (file.size > maxSize) {
            this.showStatus(`File too large. Maximum size is ${(maxSize / 1024 / 1024).toFixed(0)}MB.`, 'error');
            return;
        }

        const formData = new FormData();
        formData.append('file', file);

        try {
            this.showStatus('Uploading file...', 'info');
            
            const response = await fetch(`${this.apiPrefix}/upload`, {
                method: 'POST',
                body: formData
            });

            let data;
            try {
                data = await response.json();
            } catch (e) {
                // If response is not JSON, handle error
                if (response.status === 413) {
                    throw new Error('File too large. Maximum size is 500MB.');
                }
                const text = await response.text().catch(() => 'Unknown error');
                throw new Error(`Upload failed: ${response.status} ${response.statusText}. ${text}`);
            }

            if (!response.ok) {
                throw new Error(data.error || `Upload failed: ${response.status}`);
            }

            this.fileId = data.file_id;
            this.audioDuration = data.duration_seconds;
            this.endTime = this.audioDuration;

            // Display file info
            this.fileInfo.innerHTML = `
                <p><strong>File:</strong> ${data.filename}</p>
                <p><strong>Duration:</strong> ${this.formatTime(this.audioDuration)}</p>
            `;
            this.fileInfo.classList.remove('hidden');

            // Set up audio player
            const audioUrl = URL.createObjectURL(file);
            this.audioPlayer.src = audioUrl;
            this.audioPlayer.load();

            // Update inputs
            this.endTimeInput.max = this.audioDuration;
            this.endTimeInput.value = this.audioDuration.toFixed(1);
            this.startTimeInput.max = this.audioDuration;

            // Show player section
            this.playerSection.classList.remove('hidden');
            this.clipSection.classList.remove('hidden');
            this.downloadSection.classList.add('hidden');

            this.updateRangeVisualization();
            this.hideStatus();

        } catch (error) {
            const errorMsg = error.message || 'Unknown error occurred';
            this.showStatus(`Error: ${errorMsg}`, 'error');
            console.error('Upload error:', error);
        }
    }

    handleAudioLoaded() {
        this.totalTimeDisplay.textContent = this.formatTime(this.audioPlayer.duration);
        this.audioDuration = this.audioPlayer.duration;
        if (this.endTime === 0 || this.endTime > this.audioDuration) {
            this.endTime = this.audioDuration;
            this.endTimeInput.value = this.audioDuration.toFixed(1);
        }
        this.updateRangeVisualization();
    }

    handleTimeUpdate() {
        const current = this.audioPlayer.currentTime;
        this.currentTimeDisplay.textContent = this.formatTime(current);
    }

    handleStartTimeChange() {
        const value = parseFloat(this.startTimeInput.value) || 0;
        this.startTime = Math.max(0, Math.min(value, this.audioDuration));
        this.startTimeInput.value = this.startTime.toFixed(1);
        
        if (this.startTime >= this.endTime) {
            this.endTime = Math.min(this.startTime + 1, this.audioDuration);
            this.endTimeInput.value = this.endTime.toFixed(1);
        }
        
        this.updateRangeVisualization();
    }

    handleEndTimeChange() {
        const value = parseFloat(this.endTimeInput.value) || 0;
        this.endTime = Math.max(this.startTime, Math.min(value, this.audioDuration));
        this.endTimeInput.value = this.endTime.toFixed(1);
        this.updateRangeVisualization();
    }

    setStartFromCurrent() {
        const current = this.audioPlayer.currentTime;
        this.startTime = current;
        this.startTimeInput.value = current.toFixed(1);
        this.handleStartTimeChange();
    }

    setEndFromCurrent() {
        const current = this.audioPlayer.currentTime;
        this.endTime = current;
        this.endTimeInput.value = current.toFixed(1);
        this.handleEndTimeChange();
    }

    handleRangeBarClick(e) {
        const rect = this.rangeBar.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const percentage = clickX / rect.width;
        const time = percentage * this.audioDuration;
        
        // Determine which handle is closer
        const distToStart = Math.abs(time - this.startTime);
        const distToEnd = Math.abs(time - this.endTime);
        
        if (distToStart < distToEnd) {
            this.startTime = Math.max(0, Math.min(time, this.endTime - 0.1));
            this.startTimeInput.value = this.startTime.toFixed(1);
        } else {
            this.endTime = Math.max(this.startTime + 0.1, Math.min(time, this.audioDuration));
            this.endTimeInput.value = this.endTime.toFixed(1);
        }
        
        this.updateRangeVisualization();
    }

    startDrag(e, type) {
        e.preventDefault();
        const startX = e.clientX;
        const rect = this.rangeBar.getBoundingClientRect();
        const startPercentage = type === 'start' 
            ? this.startTime / this.audioDuration 
            : this.endTime / this.audioDuration;

        const handleMouseMove = (e) => {
            const deltaX = e.clientX - startX;
            const deltaPercentage = deltaX / rect.width;
            const newPercentage = Math.max(0, Math.min(1, startPercentage + deltaPercentage));
            const newTime = newPercentage * this.audioDuration;

            if (type === 'start') {
                this.startTime = Math.max(0, Math.min(newTime, this.endTime - 0.1));
                this.startTimeInput.value = this.startTime.toFixed(1);
            } else {
                this.endTime = Math.max(this.startTime + 0.1, Math.min(newTime, this.audioDuration));
                this.endTimeInput.value = this.endTime.toFixed(1);
            }

            this.updateRangeVisualization();
        };

        const handleMouseUp = () => {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
    }

    updateRangeVisualization() {
        if (this.audioDuration === 0) return;

        const startPercentage = (this.startTime / this.audioDuration) * 100;
        const endPercentage = (this.endTime / this.audioDuration) * 100;
        const widthPercentage = endPercentage - startPercentage;

        this.rangeFill.style.left = `${startPercentage}%`;
        this.rangeFill.style.width = `${widthPercentage}%`;

        this.startHandle.style.left = `${startPercentage}%`;
        this.endHandle.style.left = `${endPercentage}%`;

        this.rangeStartLabel.textContent = this.formatTime(this.startTime);
        this.rangeEndLabel.textContent = this.formatTime(this.endTime);
    }

    async clipAudio() {
        if (!this.fileId) {
            this.showStatus('Please upload a file first', 'error');
            return;
        }

        if (this.endTime <= this.startTime) {
            this.showStatus('End time must be greater than start time', 'error');
            return;
        }

        try {
            this.clipBtn.disabled = true;
            this.showStatus('Clipping audio...', 'info');

            const response = await fetch(`${this.apiPrefix}/clip`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    file_id: this.fileId,
                    start_time: this.startTime,
                    end_time: this.endTime
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Clipping failed');
            }

            // Track was added to library, refresh tracks list
            if (data.track_id && window.AppState && window.AppState.trackManager) {
                window.AppState.trackManager.loadTracks();
                this.showStatus('Audio clipped successfully and added to library!', 'success');
            } else {
                this.showStatus('Audio clipped successfully!', 'success');
            }
            
            this.clipBtn.disabled = false;

        } catch (error) {
            this.showStatus(`Error: ${error.message}`, 'error');
            this.clipBtn.disabled = false;
            console.error('Clip error:', error);
        }
    }

    async downloadFile() {
        if (!this.outputId) {
            this.showStatus('No clipped file available', 'error');
            return;
        }

        try {
            const response = await fetch(`${this.apiPrefix}/download/${this.outputId}`);
            
            if (!response.ok) {
                throw new Error('Download failed');
            }

            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `clipped_${this.outputId}.mp3`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);

        } catch (error) {
            this.showStatus(`Error: ${error.message}`, 'error');
            console.error('Download error:', error);
        }
    }

    showStatus(message, type = 'info') {
        this.clipStatus.textContent = message;
        this.clipStatus.className = `status-message ${type}`;
        this.clipStatus.classList.remove('hidden');
    }

    hideStatus() {
        this.clipStatus.classList.add('hidden');
    }

    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }
}

// Initialize the clipper when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    // Only initialize if we're on the clipper tab
    if (document.getElementById('clipper-tab')) {
        window.audioClipper = new AudioClipper();
    }
});


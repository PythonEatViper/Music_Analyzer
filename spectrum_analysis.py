import librosa
import librosa.display
import matplotlib.pyplot as plt
import numpy as np

# 1. Load your file
y, sr = librosa.load('/home/westwell/Music/music_tools/pro_void_layer.wav')

# 2. Convert to a Spectrogram
D = librosa.amplitude_to_db(np.abs(librosa.stft(y)), ref=np.max)

# 3. Plot it
plt.figure(figsize=(12, 6))
librosa.display.specshow(D, sr=sr, x_axis='time', y_axis='hz')
plt.colorbar(format='%+2.0f dB')
plt.title('Spectrogram: This is how I "see" your music')
plt.ylim(0, 8000) # Focus on the audible range
plt.show()

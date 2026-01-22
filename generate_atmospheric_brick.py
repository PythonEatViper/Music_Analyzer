import numpy as np
from scipy.io import wavfile

def generate_stereo_void(filename, frequency=220, duration=6.0, sample_rate=44100):
    t = np.linspace(0, duration, int(sample_rate * duration), False)

    def create_layer(lfo_speed, detune_amount):
        # A slightly different wiggle for each ear
        wiggles = 4.0 * np.sin(2 * np.pi * lfo_speed * t)
        phase_main = 2 * np.pi * (frequency * t + np.cumsum(wiggles) / sample_rate)
        phase_twin = 2 * np.pi * ((frequency + detune_amount) * t + np.cumsum(wiggles) / sample_rate)
        
        # Combine oscillators + Noise
        wave = 0.4 * np.sin(phase_main) + 0.3 * np.sin(phase_twin)
        noise = np.cumsum(np.random.normal(0, 0.008, len(t))) 
        return wave + (noise * 0.12)

    # Generate Left and Right channels with slightly different speeds
    # Left wiggles at 3.5Hz, Right wiggles at 3.7Hz. 
    # This difference creates "Stereo Width"
    left_channel = create_layer(lfo_speed=3.5, detune_amount=1.2)
    right_channel = create_layer(lfo_speed=3.7, detune_amount=1.8)

    # Envelope (Fade in/out)
    env = np.concatenate([np.linspace(0, 1, int(2*sample_rate)), 
                          np.ones(len(t)-int(5*sample_rate)), 
                          np.linspace(1, 0, int(3*sample_rate))])

    # Combine into a Stereo Array [Left, Right]
    stereo_audio = np.vstack((left_channel * env, right_channel * env)).T
    
    # Normalize and save as 16-bit Stereo
    stereo_audio /= np.max(np.abs(stereo_audio))
    wavfile.write(filename, sample_rate, (stereo_audio * 32767).astype(np.int16))
    print(f"3D Stereo Void saved: {filename}")

generate_stereo_void('final_stereo_void.wav')

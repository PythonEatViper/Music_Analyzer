# Music Tools

A collection of web-based music processing tools with a clean, modular architecture.

## Features

### ✂️ Audio Clipper
- Upload audio files (MP3, M4A, WAV, OGG, FLAC)
- Preview audio with built-in player
- Precise time range selection with visual controls
- Clip audio to selected range
- Download clipped audio files

## Requirements

- Python 3.7+
- FFmpeg (required by pydub for audio processing)

### Installing FFmpeg

**Ubuntu/Debian:**
```bash
sudo apt-get update
sudo apt-get install ffmpeg
```

**macOS:**
```bash
brew install ffmpeg
```

**Windows:**
Download from [FFmpeg website](https://ffmpeg.org/download.html) and add to PATH.

## Installation

1. Navigate to the project directory:
```bash
cd music_tools
```

2. Install Python dependencies:
```bash
pip install -r requirements.txt
```

## Usage

1. Start the server:
```bash
python app.py
```

2. Open your browser and navigate to:
```
http://localhost:5000
```

3. Select a tool from the main page and start using it!

## Project Structure

```
music_tools/
├── app.py                 # Main Flask application
├── requirements.txt       # Python dependencies
├── README.md             # This file
├── features/             # Feature modules
│   ├── __init__.py
│   └── clipper.py        # Audio clipper feature
├── templates/            # HTML templates
│   ├── index.html        # Main landing page
│   └── clipper.html      # Clipper tool page
└── static/               # Static files
    ├── css/
    │   └── style.css     # Stylesheet
    └── js/
        └── clipper.js    # Clipper JavaScript
```

## Architecture

The application is designed with modularity in mind:

- **Main App (`app.py`)**: Entry point that registers feature blueprints
- **Features (`features/`)**: Each tool is a separate module/blueprint
- **Templates**: HTML pages for each feature
- **Static Files**: Shared CSS and feature-specific JavaScript

This structure makes it easy to add new tools:
1. Create a new feature module in `features/`
2. Create a template in `templates/`
3. Add JavaScript in `static/js/` if needed
4. Register the blueprint in `app.py`

## API Endpoints

### Clipper Feature (`/clipper/`)

- `GET /clipper/` - Clipper tool page
- `POST /clipper/api/upload` - Upload an audio file
- `POST /clipper/api/clip` - Clip audio based on time range
- `GET /clipper/api/download/<output_id>` - Download clipped audio
- `POST /clipper/api/cleanup` - Clean up temporary files

## Future Enhancements

Potential tools to add:

- [ ] Audio Effects (fade in/out, volume adjustment)
- [ ] Format Converter
- [ ] Audio Merger
- [ ] BPM Analyzer
- [ ] Audio Normalizer
- [ ] Batch Processing

## License

MIT License - feel free to use and modify as needed.



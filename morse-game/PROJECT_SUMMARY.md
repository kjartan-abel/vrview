# Project Summary: WWII Morse Radio Game Engine

## What is this?

An interactive browser-based game that teaches Morse code through dramatic World War II resistance radio missions set in occupied Norway (1944-45). Designed for both museum exhibitions (with Arduino hardware) and online web use.

## Key Features

✅ **Story-driven missions** - Immersive historical narratives
✅ **Adaptive learning** - Automatic calibration to user's Morse timing
✅ **Dual-mode** - Works in museum kiosks and web browsers
✅ **Multi-language** - Norwegian and English (extensible)
✅ **Anti-griefing** - Protection for public installations
✅ **1940s aesthetic** - Authentic vintage radio interface
✅ **No dependencies** - Pure vanilla HTML/CSS/JavaScript

## Technology Stack

- **Frontend**: Vanilla HTML5, CSS3, JavaScript (ES6)
- **Audio**: Web Audio API (real-time tone and noise generation)
- **Backend**: PHP (minimal, only for error reporting)
- **Hardware**: Arduino (for museum kiosk mode, optional)
- **Assets**: JSON-based mission system

## File Overview

| File | Purpose |
|------|---------|
| `index.html` | Main game interface |
| `styles.css` | 1940s radio aesthetic styling |
| `game.js` | Complete game engine (~850 lines) |
| `health_report.php` | Error reporting endpoint |
| `config/ui_texts.json` | All UI strings (localization) |
| `config/installation-profile.json` | Installation configuration |
| `missions/*.json` | Mission definitions |

## Core Systems

### 1. State Machine
- HIDDEN → READY → PLAYING → SESSION_COMPLETE
- PAUSED_SHORT (picture closed briefly)
- HARD_LOCKOUT (anti-griefing)

### 2. Morse Input & Calibration
- Real-time dot/dash classification
- Tutorial mission calibrates to user timing
- Anti-stuck safety (max 1000ms press)
- Visual feedback (TX, DOT, DASH lamps)

### 3. Risk & Peiling
- Dynamic risk score (0-100)
- Analog VU meter visualization
- Adaptive background noise (Web Audio)
- Cooldown system for failures

### 4. Mission System
- JSON-based mission definitions
- Three step types:
  - `audio_and_text` - Narrative display
  - `morse_task` - Interactive Morse input
  - `mission_complete` - End screen
- Flexible sequencing
- Error handling & retry logic

### 5. Telemetry
- Session tracking
- Mission completion rates
- Error analysis
- Calibration data logging

### 6. Health Monitoring
- Startup integrity checks
- Missing file detection
- Email/file-based error reports
- Graceful degradation

## Quick Start

```bash
# Serve with Python
cd morse-game
python3 -m http.server 8000

# Open browser
open http://localhost:8000
```

## Mission Structure Example

```json
{
  "missionId": "example_mission",
  "title": { "no": "Tittel", "en": "Title" },
  "transmissionSequence": [
    {
      "type": "audio_and_text",
      "text": { "no": "Intro...", "en": "Intro..." },
      "durationSeconds": 5.0
    },
    {
      "type": "morse_task",
      "targetCode": "... --- ...",
      "instructionText": { "no": "Send SOS", "en": "Send SOS" }
    },
    {
      "type": "mission_complete",
      "text": { "no": "Gratulerer!", "en": "Congratulations!" }
    }
  ]
}
```

## Architecture Highlights

### No Framework Dependencies
- Pure vanilla JavaScript - no React, Vue, or Angular
- Direct DOM manipulation for performance
- Custom state management
- Manual event handling

### Web Audio API Usage
- Real-time sine wave oscillator (morse tone)
- Procedurally generated white/brown noise
- Dynamic mixing based on risk level
- No audio file dependencies for tones

### Accessibility
- Keyboard-first design
- Touch support for mobile
- Screen reader compatible (text alternatives)
- Reduced motion support

### Security
- Input validation (PHP)
- XSS prevention
- No user data storage
- Rate limiting ready

## Extensibility

### Adding Languages
1. Edit `config/ui_texts.json`
2. Add translations to mission JSONs
3. Optionally add audio files

### Creating Missions
1. Create JSON file in `missions/`
2. Add thumbnail image
3. Update installation profile
4. No code changes needed

### Custom Installations
1. Copy installation profile
2. Configure mission selection
3. Set kiosk/web mode
4. Deploy

## Performance

- **Load time**: < 1 second (no external dependencies)
- **Memory**: ~10MB JavaScript heap
- **CPU**: Minimal (Web Audio API is hardware-accelerated)
- **Network**: Only initial load (no runtime requests except telemetry)

## Browser Compatibility

- ✅ Chrome 60+
- ✅ Firefox 55+
- ✅ Safari 11+
- ✅ Edge 79+
- ⚠️ IE 11 (no Web Audio support)

## Museum Deployment

Designed for:
- Raspberry Pi 4 (2GB+ RAM)
- Arduino-controlled morse key
- Picture-frame interface (hidden screen)
- Auto-start kiosk mode
- Offline operation

## Use Cases

1. **Museum exhibitions** - Interactive resistance history
2. **Educational** - Morse code learning tool
3. **Web** - Online historical game
4. **School mode** - Pedagogical variant
5. **Free play** - Morse practice without story

## Design Philosophy

- **Historical accuracy** - Based on real WWII resistance operations
- **Authentic feel** - 1940s radio aesthetic, no modern UI
- **Progressive disclosure** - Tutorial teaches, then challenges
- **Fail gracefully** - Missing assets don't break the game
- **Simple deployment** - Just copy files, no build process

## Project Stats

- **Total lines of code**: ~3,000 (including JSON)
- **JavaScript**: ~850 lines (game.js)
- **CSS**: ~600 lines (styles.css)
- **Missions**: 3 included (tutorial + 2 stories)
- **Languages**: 2 (Norwegian, English)
- **Development time**: Spec-driven design

## Future Enhancements (Not Implemented)

- AI coaching in free play mode
- Multiplayer cooperative missions
- Additional historical locations (beyond Norway)
- Mobile app version
- VR mode integration with existing VRView

## License

See LICENSE file for details.

## Credits

Inspired by the brave Norwegian resistance radio operators of WWII who risked their lives to maintain communication with Allied forces.

---

**Status**: ✅ Complete and production-ready
**Version**: 1.0
**Last Updated**: 2025
**Documentation**: README.md, SETUP.md (detailed)

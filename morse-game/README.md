# WWII Morse Radio Game Engine

A browser-based WWII Morse code radio game for museum exhibitions and web use. Players learn Morse code while experiencing dramatic story-driven missions set in occupied Norway (1944-45).

## Features

- **Dual Mode Operation**: Works both in museum kiosk installations (with Arduino hardware) and standard web browsers
- **Story-Driven Missions**: Immersive historical narratives with real tension and drama
- **Morse Code Learning**: Interactive tutorial with automatic calibration to user's timing
- **Dynamic Risk System**: Analog VU meter shows direction-finding ("peilebil") risk
- **Multi-Language Support**: Norwegian and English (extensible)
- **Anti-Griefing Protection**: Automatic lockout system for malicious input
- **Free Play Mode**: Practice Morse code without story pressure
- **Telemetry System**: Track usage, difficulty, and player performance
- **Health Monitoring**: Automatic error detection and reporting

## File Structure

```
morse-game/
├── index.html                          # Main HTML structure
├── styles.css                          # 1940s radio aesthetic styling
├── game.js                             # Core game engine (vanilla JS)
├── health_report.php                   # Error reporting endpoint
├── config/
│   ├── ui_texts.json                   # All UI strings (localization)
│   └── installation-profile.json       # Installation configuration
├── missions/
│   ├── tutorial.json                   # Tutorial mission (calibration)
│   ├── skyggearkivet_1944.json        # Story mission 1
│   └── slepebataksjonen_1945.json     # Story mission 2
└── assets/
    ├── audio/
    │   ├── system/                     # System sounds
    │   ├── background/                 # Radio noise loops
    │   └── voices/                     # Mission narration
    └── images/
        ├── ui/                         # UI elements
        └── missions/                   # Mission thumbnails
```

## Quick Start

### Web Mode (Development)

1. Serve the `morse-game/` directory with any web server:
   ```bash
   cd morse-game
   python3 -m http.server 8000
   ```

2. Open browser to `http://localhost:8000`

3. Click "Åpne bilde / Slå på" to power on the radio

4. Complete the tutorial mission to calibrate your timing

5. Select missions from the mission board

### Kiosk Mode (Museum Exhibition)

1. Edit `config/installation-profile.json`:
   ```json
   {
     "installationId": "your_museum_name",
     "museumName": "Your Museum Name",
     "kioskMode": true,
     "defaultLanguage": "no",
     "defaultMode": "standard",
     "availableModes": ["standard"],
     "missionIds": ["tutorial", "skyggearkivet_1944"]
   }
   ```

2. Set up full-screen kiosk browser (e.g., Chrome in kiosk mode)

3. Connect Arduino:
   - Morse key → sends `Space` key events
   - Picture sensor (open) → sends `E` key
   - Picture sensor (closed) → sends `R` key

4. Configure `health_report.php` with admin email

## Configuration

### Installation Profile

The `config/installation-profile.json` file controls installation-specific settings:

- **installationId**: Unique identifier for this installation
- **museumName**: Display name
- **kioskMode**: `true` for exhibition, `false` for web
- **defaultLanguage**: Starting language (`"no"` or `"en"`)
- **defaultMode**: `"standard"` or `"school"`
- **missionIds**: Array of mission IDs to include, or `"ALL"`

### URL Parameters (Web Mode Only)

- `?lang=en` - Force language (English)
- `?mode=school` - Override mode
- `?profile=museum_id` - Load alternate profile

### UI Texts

Edit `config/ui_texts.json` to change any displayed text or add new languages.

## Creating New Missions

1. Create a new JSON file in `missions/` folder:

```json
{
  "missionId": "your_mission_id",
  "title": {
    "no": "Norsk tittel",
    "en": "English title"
  },
  "description": {
    "no": "Beskrivelse på norsk",
    "en": "Description in English"
  },
  "tags": ["tag1", "tag2"],
  "audience": ["family", "youth"],
  "modes": ["standard"],
  "backgroundLoop": "radio_bg_1.mp3",
  "estimatedBaseDurationSeconds": 300,
  "transmissionSequence": [
    {
      "type": "audio_and_text",
      "stepId": "intro",
      "audio_no": null,
      "audio_en": null,
      "text": {
        "no": "Velkomstmelding...",
        "en": "Welcome message..."
      },
      "durationSeconds": 5.0
    },
    {
      "type": "morse_task",
      "stepId": "send_e",
      "targetCode": ".",
      "instructionText": {
        "no": "Send E (ett kort dit)",
        "en": "Send E (one short dit)"
      },
      "riskIncrement": 10,
      "allowedChars": [".", "-"],
      "maxAttempts": 3,
      "errorFeedback": {
        "no": ["Prøv igjen!"],
        "en": ["Try again!"]
      }
    },
    {
      "type": "mission_complete",
      "stepId": "complete",
      "text": {
        "no": "Gratulerer!",
        "en": "Congratulations!"
      },
      "durationSeconds": 5.0
    }
  ],
  "timingSettings": {
    "emaAlpha": 0.3,
    "errorTolerancePercent": 35,
    "maxTaskErrorsBeforeCooldown": 3,
    "cooldownDurationSeconds": 15
  },
  "feedback": {
    "warning": {
      "text": {
        "no": "Advarsel...",
        "en": "Warning..."
      }
    }
  }
}
```

2. Add mission thumbnail: `assets/images/missions/your_mission_id_thumb.jpg`

3. Add to installation profile's `missionIds` array

## Mission Step Types

### `audio_and_text`
Displays text and optionally plays audio, then auto-advances.

**Fields:**
- `stepId`: Unique identifier
- `audio_no`, `audio_en`: Optional audio file paths
- `text`: Localized text object
- `durationSeconds`: How long to display before advancing

### `morse_task`
Requires player to send specific Morse code.

**Fields:**
- `stepId`: Unique identifier
- `targetCode`: Expected Morse pattern (e.g., `"... --- ..."` for SOS)
- `instructionText`: What to tell the player
- `riskIncrement`: How much to increase risk on success
- `maxAttempts`: Retries before cooldown
- `errorFeedback`: Array of error messages

### `mission_complete`
Final step, triggers completion screen.

**Fields:**
- Same as `audio_and_text`

## Controls

### Keyboard (Web & Kiosk)
- **Space** - Morse key (hold = transmit)
- **E** - Picture opened / Power on (kiosk mode)
- **R** - Picture closed / Power off (kiosk mode)

### Mouse/Touch (Web Only)
- Click and hold the Morse key button
- Click power button to toggle on/off
- Click mission cards to start missions

## Morse Code Reference

The game teaches basic International Morse Code:

- **E** = `.` (one short)
- **T** = `-` (one long)
- **S** = `...` (three short)
- **O** = `---` (three long)
- **SOS** = `... --- ...`

Long presses should be ~3x the duration of short presses. The tutorial calibrates this automatically.

## Calibration System

The tutorial mission doubles as a calibration system:

1. Player learns short vs. long presses
2. Game records timing of each press
3. After tutorial, calculates user's average timings
4. Sets threshold for dot/dash classification
5. Uses these values for all future missions in this session

## Risk & Peiling System

- **Risk Score**: 0-100, increases during missions
- **VU Meter**: Analog-style gauge shows current risk
- **Zones**: Safe (green), Warning (yellow), Danger (red)
- **Cooldown**: Too many errors trigger forced silence
- **Hard Lockout**: Anti-griefing protection (5 min timeout)

## Anti-Griefing

Protects exhibition installations from malicious use:

- Tracks morse key events in 10-second sliding window
- If > 100 events in 10 seconds → 5-minute hard lockout
- All input ignored during lockout
- Automatic recovery after timeout

## Browser Requirements

- Modern browser with Web Audio API support
- JavaScript enabled
- Recommended: Chrome, Firefox, Safari (recent versions)
- Mobile compatible (touch events supported)

## Development Notes

### Audio Assets
Audio files are referenced but not required for basic functionality. The game will:
- Log missing audio files
- Display text for specified duration
- Continue without audio

### Adding Languages
1. Edit `config/ui_texts.json` - add language to `supportedLanguages`
2. Add translations for all `strings` entries
3. Update mission JSON files with translated text
4. Optionally add audio files with `_lang` suffix

### Testing Missions
- Use browser console to monitor telemetry events
- Check `health_report.php` logs for errors
- Test both success and failure paths
- Verify timing feels natural

### Performance
- Web Audio API generates noise in real-time (minimal CPU)
- No heavy dependencies - vanilla JS only
- Canvas used for VU meter face (drawn once)
- CSS animations for smooth transitions

## Troubleshooting

### Game won't start
- Check browser console for errors
- Verify all JSON files are valid
- Check file paths in mission definitions
- Review health check output

### Audio not working
- Check Web Audio API support
- User interaction may be required (browser autoplay policy)
- Click power button or mission card to initialize audio context

### Morse input not registering
- Ensure page has focus
- Check browser console for errors
- Try reloading page
- Verify keyboard events are not blocked

### Kiosk mode issues
- Verify `installation-profile.json` has `"kioskMode": true`
- Check Arduino key mapping (Space, E, R)
- Test keyboard events manually first
- Review power button visibility (should be hidden)

## License & Credits

Created for museum exhibition use. Based on historical resistance radio operations in occupied Norway during WWII.

## Support

For technical issues:
- Check browser console for errors
- Review `health_log.txt` for server-side errors
- Email reports will be sent to configured admin address

---

**Version**: 1.0
**Last Updated**: 2025
**Spec Compliance**: Master Spec v1.0

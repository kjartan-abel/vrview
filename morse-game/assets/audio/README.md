# Audio Assets

## Directory Structure

- **system/** - System sounds (warnings, alerts, UI feedback)
- **background/** - Radio noise loops and ambient audio
- **voices/** - Mission voice lines (Norwegian only for now)

## File Naming Convention

- Mission audio: `{missionId}_{stepId}.{lang}.mp3`
  - Example: `skyggearkivet_intro.no.mp3`
- System audio: `{effect_name}.mp3`
  - Example: `warning.no.mp3`, `takeover.no.mp3`
- Background loops: `radio_bg_{variant}.mp3`
  - Example: `radio_bg_3.mp3`

## Notes

- All audio files should be MP3 format for compatibility
- Keep file sizes reasonable for web delivery
- System sounds should be under 2 seconds typically
- Background loops should seamlessly loop

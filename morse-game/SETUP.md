# Setup Guide - WWII Morse Radio Game

## Quick Setup for Testing (Local Development)

### Option 1: Python Simple Server

```bash
cd morse-game
python3 -m http.server 8000
```

Then open: `http://localhost:8000`

### Option 2: PHP Built-in Server

```bash
cd morse-game
php -S localhost:8000
```

Then open: `http://localhost:8000`

### Option 3: Node.js http-server

```bash
npm install -g http-server
cd morse-game
http-server -p 8000
```

Then open: `http://localhost:8000`

## Web Server Deployment

### Apache Setup

1. Copy `morse-game/` to your web root:
   ```bash
   cp -r morse-game /var/www/html/morse-game
   ```

2. Ensure PHP is installed and enabled

3. Set permissions:
   ```bash
   chmod 755 /var/www/html/morse-game
   chmod 666 /var/www/html/morse-game/health_log.txt
   chmod 644 /var/www/html/morse-game/*.php
   ```

4. Configure email in `health_report.php`:
   ```php
   $ADMIN_EMAIL = 'your-email@museum.org';
   ```

5. Test: `https://yourserver.com/morse-game/`

### Nginx Setup

1. Copy files to web root:
   ```bash
   cp -r morse-game /usr/share/nginx/html/morse-game
   ```

2. Ensure PHP-FPM is installed and running

3. Add location block to nginx config:
   ```nginx
   location /morse-game {
       try_files $uri $uri/ =404;
       index index.html;
   }

   location ~ \.php$ {
       fastcgi_pass unix:/var/run/php/php7.4-fpm.sock;
       fastcgi_index index.php;
       include fastcgi_params;
   }
   ```

4. Reload nginx:
   ```bash
   sudo systemctl reload nginx
   ```

## Museum Kiosk Installation

### Hardware Requirements

- Raspberry Pi 4 (2GB+ RAM) or similar
- Display (any resolution, hidden behind picture frame)
- Arduino Uno or compatible
- Morse telegraph key (or button)
- Reed switch / magnetic sensor for picture frame
- Speakers (optional but recommended)

### Arduino Setup

1. **Install Arduino IDE** on development machine

2. **Create Arduino sketch** (`morse_key_controller.ino`):

```cpp
// Morse Radio Game - Arduino Controller
// Sends keyboard events to Raspberry Pi via USB serial

const int MORSE_KEY_PIN = 2;    // Morse key connected to pin 2
const int PICTURE_OPEN_PIN = 3; // Reed switch for picture open
const int PICTURE_CLOSE_PIN = 4; // Reed switch for picture close (or use one pin)

void setup() {
  Serial.begin(9600);
  pinMode(MORSE_KEY_PIN, INPUT_PULLUP);
  pinMode(PICTURE_OPEN_PIN, INPUT_PULLUP);
  pinMode(PICTURE_CLOSE_PIN, INPUT_PULLUP);
}

void loop() {
  // Morse key - send as Space bar
  static bool morseKeyWasPressed = false;
  bool morseKeyPressed = digitalRead(MORSE_KEY_PIN) == LOW;

  if (morseKeyPressed && !morseKeyWasPressed) {
    // Key down - send Space press
    Keyboard.press(' ');
  } else if (!morseKeyPressed && morseKeyWasPressed) {
    // Key up - release Space
    Keyboard.release(' ');
  }
  morseKeyWasPressed = morseKeyPressed;

  // Picture opened - send 'E'
  static bool pictureWasOpen = false;
  bool pictureOpen = digitalRead(PICTURE_OPEN_PIN) == LOW;

  if (pictureOpen && !pictureWasOpen) {
    Keyboard.press('e');
    delay(50);
    Keyboard.release('e');
  }
  pictureWasOpen = pictureOpen;

  // Picture closed - send 'R'
  static bool pictureWasClosed = false;
  bool pictureClosed = digitalRead(PICTURE_CLOSE_PIN) == LOW;

  if (pictureClosed && !pictureWasClosed) {
    Keyboard.press('r');
    delay(50);
    Keyboard.release('r');
  }
  pictureWasClosed = pictureClosed;

  delay(10);
}
```

3. **Upload to Arduino** with USB Keyboard emulation enabled

### Raspberry Pi Setup

1. **Install Raspberry Pi OS Lite**

2. **Install required packages**:
   ```bash
   sudo apt update
   sudo apt install -y chromium-browser unclutter xdotool php nginx
   ```

3. **Copy game files**:
   ```bash
   scp -r morse-game/ pi@raspberrypi:/home/pi/
   ```

4. **Edit installation profile**:
   ```bash
   nano /home/pi/morse-game/config/installation-profile.json
   ```

   Set:
   ```json
   {
     "installationId": "your_museum_kiosk_01",
     "kioskMode": true,
     "defaultLanguage": "no",
     "missionIds": ["tutorial", "skyggearkivet_1944", "slepebataksjonen_1945"]
   }
   ```

5. **Create kiosk startup script** (`/home/pi/start_kiosk.sh`):
   ```bash
   #!/bin/bash

   # Disable screen blanking
   xset s off
   xset -dpms
   xset s noblank

   # Hide cursor
   unclutter -idle 0 &

   # Start Chromium in kiosk mode
   chromium-browser --noerrdialogs \
     --disable-infobars \
     --kiosk \
     --incognito \
     file:///home/pi/morse-game/index.html
   ```

6. **Make executable**:
   ```bash
   chmod +x /home/pi/start_kiosk.sh
   ```

7. **Auto-start on boot** (edit `/etc/xdg/lxsession/LXDE-pi/autostart`):
   ```
   @/home/pi/start_kiosk.sh
   ```

8. **Reboot**:
   ```bash
   sudo reboot
   ```

### Wiring Diagram

```
Arduino Pins:
  Pin 2 (Digital Input) ──── Morse Key ──── GND
  Pin 3 (Digital Input) ──── Picture Open Reed Switch ──── GND
  Pin 4 (Digital Input) ──── Picture Close Reed Switch ──── GND

Connect Arduino USB to Raspberry Pi USB port
```

## Configuration for Different Museums

### Create Custom Profile

1. Copy `installation-profile.json`:
   ```bash
   cp config/installation-profile.json config/museum-oslo.json
   ```

2. Edit for specific museum:
   ```json
   {
     "installationId": "oslo_resistance_museum",
     "museumName": "Oslo Resistance Museum",
     "kioskMode": true,
     "defaultLanguage": "no",
     "missionIds": ["tutorial", "oslo_mission_1", "oslo_mission_2"]
   }
   ```

3. Load via URL parameter:
   ```
   http://localhost:8000/?profile=museum-oslo
   ```

### Creating Museum-Specific Missions

1. Research local resistance history
2. Create mission JSON in `missions/` folder
3. Write compelling narrative
4. Add mission thumbnail image
5. Add to museum's installation profile
6. Test thoroughly

## Testing Checklist

- [ ] Health check passes on startup
- [ ] Mission board loads and displays missions
- [ ] Tutorial mission starts and completes
- [ ] Morse input registers (TX lamp lights)
- [ ] Dot/Dash lamps flash correctly
- [ ] VU meter needle moves
- [ ] Story missions play through
- [ ] Error messages show for wrong morse input
- [ ] Cooldown system activates after errors
- [ ] Mission completion screen appears
- [ ] Free play mode works
- [ ] Language toggle works (web mode)
- [ ] Picture open/close triggers correct state changes (kiosk)
- [ ] Hard lockout activates on rapid key spam
- [ ] Audio tone plays during morse transmission
- [ ] Background noise changes with risk level
- [ ] Health report email sends (or logs to file)

## Troubleshooting

### Arduino not recognized
```bash
# Check USB connection
lsusb

# Check serial permissions
sudo usermod -a -G dialout $USER
# Then logout and login again
```

### Chromium won't start in kiosk mode
```bash
# Check X server is running
echo $DISPLAY

# Test Chromium manually
DISPLAY=:0 chromium-browser --version
```

### PHP mail() not working
- Check `/var/log/mail.log`
- Verify PHP mail settings in `php.ini`
- Test with command line: `echo "test" | mail -s "test" your@email.com`
- Fallback: Check `health_log.txt` for file-based logging

### Morse key too sensitive
- Adjust `dotDashThresholdMs` in calibration
- Add hardware debouncing capacitor (0.1µF)
- Increase delay in Arduino sketch

## Performance Optimization

### For Web Deployment

1. **Minify JavaScript**:
   ```bash
   # Using terser
   npm install -g terser
   terser game.js -c -m -o game.min.js
   ```

2. **Compress CSS**:
   ```bash
   # Using cssnano
   npm install -g cssnano-cli
   cssnano styles.css styles.min.css
   ```

3. **Enable gzip** (Apache `.htaccess`):
   ```apache
   <IfModule mod_deflate.c>
     AddOutputFilterByType DEFLATE text/html text/css application/javascript application/json
   </IfModule>
   ```

### For Raspberry Pi

1. **Reduce video memory** (edit `/boot/config.txt`):
   ```
   gpu_mem=128
   ```

2. **Disable unnecessary services**:
   ```bash
   sudo systemctl disable bluetooth
   sudo systemctl disable wifi
   ```

3. **Optimize browser**:
   - Use `--disable-gpu` flag for older Pi models
   - Reduce canvas resolution if needed

## Security Notes

### For Public Web Deployment

1. **HTTPS required** for Web Audio API on modern browsers
2. **Rate limiting** on `health_report.php` to prevent spam
3. **Input validation** already included in PHP script
4. **No user data** is stored (only telemetry in browser memory)

### For Kiosk Mode

1. **Lock down Raspberry Pi**:
   - Disable SSH after setup
   - Use strong passwords
   - Firewall rules if networked

2. **Physical security**:
   - Lock case
   - Secure cables
   - Hide power buttons

## Updates and Maintenance

### Adding New Missions

1. Create mission JSON file
2. Add to installation profile
3. Add thumbnail image
4. No restart needed - reload page

### Updating UI Texts

1. Edit `config/ui_texts.json`
2. Reload page

### Updating Game Logic

1. Edit `game.js`
2. Test in development
3. Deploy to production
4. Clear browser cache

## Backup and Restore

### Backup Configuration

```bash
# Backup all config and missions
tar -czf morse-game-backup-$(date +%Y%m%d).tar.gz \
  config/ missions/ health_log.txt
```

### Restore

```bash
# Extract backup
tar -xzf morse-game-backup-20250115.tar.gz
```

## Support

For installation support:
- Check this guide first
- Review README.md for game mechanics
- Check browser console for JavaScript errors
- Review `health_log.txt` for PHP errors
- Test with Python simple server first

---

**Document Version**: 1.0
**Last Updated**: 2025-01-15

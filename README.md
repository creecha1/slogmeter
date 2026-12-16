# Slogmeter

Belichtungsmesser fürs iPhone für **S-Log2 / S-Log3** auf Sony-Kameras: α6300 / 6500 / 6700, ZV-1A, ZV-E10, ZV-E10 II, α7 II bis V, α7C / C II / CR, α7S bis S III, α7R II bis VI. Die Kamera wählst du in den Einstellungen.

**App öffnen: https://creecha1.github.io/slogmeter/**

## Was es kann

- Szene fotografieren, auf das Motiv tippen, Blende wählen
- Vorschlag für ISO (je nach Kamera, auch Dual Base ISO), ND-Filter, Verschlusszeit und Zebrawert
- S-Log-Pegel für Schatten, Motiv und Lichter, dazu Falschfarben
- Warnungen bei Clipping oder unpassender Blende

## Benutzen

1. Link in Safari öffnen, „Teilen“ → „Zum Home-Bildschirm“.
2. Unter „Einstellungen“ Bildrate, Objektiv und ND-Filter wählen.
3. „Szene messen“, auf das Motiv tippen, Werte an der Kamera einstellen.
4. Mit Zebra oder Waveform prüfen und bei Abweichung die Kalibrierung anpassen.

## Kamera

Log-Aufnahme ein („Flexible ISO“), Farbraum S-Gamut3.Cine / S-Log3.

## So wird gerechnet

Aus den EXIF-Daten des Fotos (ISO, Zeit, Blende) und der Helligkeit im Bild wird die Leuchtdichte geschätzt (Objektmessung, K = 12,5). Sie wird über die S-Log3-Kurve auf die Einstellungen der Kamera umgerechnet. Standard ist +1,7 Blenden Überbelichtung, bei hohem Kontrast weniger, um die Lichter zu schützen.

## Grenzen

Die Werte sind eine Schätzung: Das iPhone bearbeitet seine Fotos, und Safari erlaubt kein messendes Livebild. Fotos werden nur im Browser ausgewertet und nicht hochgeladen.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `index.html` | Oberfläche |
| `app.js` | Bedienung und Bildauswertung |
| `meter.js` | S-Log3 und Belichtungslogik |

Inoffizielles Projekt, nicht von Sony.


## Kameras

Basis-ISO und Log-Kurve stehen pro Kamera in `meter.js` (`CAMERAS`). Mit * markierte Modelle im Dropdown sind nicht sicher geprüft: bitte im Kameramenü kontrollieren und gern per Issue melden.

## Automatische Belichtungswerte (iPhone)

„FOTO MESSEN" nimmt das Foto über die Kamera im Browser auf (`getUserMedia` + `ImageCapture.takePhoto()`). Die Datei enthält ISO, Zeit und Blende und wird direkt ausgewertet. Bei Fotos aus der Mediathek entfernt iOS diese Daten, dann werden sie von Hand gewählt.

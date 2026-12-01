---
title: "Color Detection Controlling Arduino"
summary: "A webcam detects blue, green, and red objects with OpenCV and sends serial commands to an Arduino that lights matching LEDs and a buzzer."
category: "Engineering"
tech: ["Python", "OpenCV", "PySerial", "Arduino Uno"]
keyFeatures:
  - "HSV color detection for blue, green, and red"
  - "Serial protocol that lets each LED light independently or together"
  - "LED and buzzer output on an Arduino Uno"
startDate: "2026"
featured: true
status: "published"
---

A laboratory activity that links computer vision to physical hardware. A Python script reads the webcam, detects colors using OpenCV, and sends a code over serial to an Arduino, which then switches the matching LEDs and a buzzer.
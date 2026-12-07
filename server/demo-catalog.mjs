// Fictional fixtures. Prices are in LKR here and converted to cents for MySQL.
export const customers = [
  ['Nethmi Wijesinghe', 'Nugegoda'], ['Kavindu Jayasinghe', 'Kandy'], ['Fathima Rizna', 'Dehiwala'],
  ['Ashen Perera', 'Moratuwa'], ['Shalini Rajendran', 'Jaffna'], ['Dilshan Fernando', 'Negombo'],
  ['Ayesha Nizam', 'Kalmunai'], ['Hasini Madushika', 'Matara'], ['Tharindu Abeyratne', 'Kurunegala'],
  ['Meera Sivarajah', 'Batticaloa'], ['Sahan Dissanayake', 'Anuradhapura'], ['Piumi Gunasekara', 'Galle'],
  ['Naveen Wickramasinghe', 'Panadura'], ['Isuri Weerasinghe', 'Homagama'], ['Safna Haniffa', 'Beruwala'],
  ['Kasun Senanayake', 'Badulla'], ['Anjali Kanagaratnam', 'Wellawatte'], ['Ravindu Ekanayake', 'Kegalle'],
  ['Nimesha Karunaratne', 'Ratnapura'], ['Faris Mohamed', 'Akkaraipattu'], ['Sachini Amarasinghe', 'Wattala'],
  ['Arjun Tharmalingam', 'Vavuniya'], ['Hiruni Bandara', 'Gampaha'], ['Malith Herath', 'Kadawatha'],
  ['Zahra Ishaq', 'Puttalam'], ['Keshan Dias', 'Mount Lavinia'], ['Darshana Hettiarachchi', 'Embilipitiya'],
  ['Kavisha Samarakoon', 'Chilaw'], ['Thivya Selvakumar', 'Trincomalee'], ['Ama Silva', 'Horana'],
]

// Name, device categories, skills, availability and work-capacity minutes.
export const technicians = [
  ['Dinuka Rathnayake', ['laptop'], ['motherboard', 'power', 'charging'], true, 720],
  ['Sanduni de Silva', ['laptop'], ['hardware', 'display', 'keyboard', 'charging'], true, 420],
  ['Imran Naufal', ['mobile', 'tablet'], ['charging', 'display', 'battery'], true, 540],
  ['Praveen Selvan', ['mobile'], ['iphone', 'motherboard', 'power'], true, 480],
  ['Gayan Kumara', ['desktop'], ['power', 'hardware', 'gaming'], true, 480],
  ['Shenali Cooray', ['laptop', 'desktop'], ['windows', 'software', 'hardware', 'motherboard', 'power'], true, 300],
  ['Abdul Sameer', ['laptop', 'desktop'], ['storage', 'data recovery', 'hardware'], true, 540],
  ['Ishara Kulatunga', ['other', 'tablet'], ['electronics', 'battery', 'display'], false, 360],
]

export const parts = [
  ['DC-INSP15', 'Dell Inspiron 15 DC-in jack', 3200], ['MOS-30V', '30 V input MOSFET pair', 4200],
  ['FAN-VICTUS', 'HP Victus 15 cooling fan', 7600], ['LCD-E14', 'ThinkPad E14 14-inch IPS panel', 24900],
  ['BAT-A2338', 'MacBook Pro A2338 battery pack', 24900], ['KB-A315', 'Acer Aspire A315 keyboard', 8800],
  ['USBC-A54', 'Samsung Galaxy A54 USB-C sub-board', 6300], ['BAT-IP12', 'iPhone 12 battery', 12900],
  ['SSD-NV-512', '512 GB NVMe Gen 3 SSD', 14500], ['RAM-D4-8S', '8 GB DDR4 SO-DIMM', 7800],
  ['PSU-550B', '550 W Bronze desktop power supply', 16500], ['LCD-TABA8', 'Galaxy Tab A8 display assembly', 26900],
  ['THERM-4G', 'Thermal compound 4 g', 2400], ['USBC-RN12', 'Redmi Note 12 charging board', 5500],
  ['CHG-65D', 'Dell 65 W barrel charger', 7400], ['CHG-65H', 'HP 65 W smart-pin charger', 8100],
  ['CHG-65C', '65 W USB-C PD adapter', 11200], ['RAM-D3-4S', '4 GB DDR3L SO-DIMM', 3100],
  ['RAM-D3-8S', '8 GB DDR3L SO-DIMM', 5600], ['RAM-D4-16S', '16 GB DDR4 SO-DIMM', 13500],
  ['RAM-D4-16D', '16 GB DDR4 desktop DIMM', 12800], ['RAM-D5-16S', '16 GB DDR5 SO-DIMM', 19500],
  ['RAM-D5-32D', '32 GB DDR5 desktop DIMM kit', 36500], ['SSD-SATA-256', '256 GB SATA SSD', 8900],
  ['SSD-SATA-512', '512 GB SATA SSD', 13600], ['SSD-SATA-1T', '1 TB SATA SSD', 23900],
  ['SSD-NV-1T', '1 TB NVMe Gen 4 SSD', 24800], ['SSD-NV-2T', '2 TB NVMe Gen 4 SSD', 45900],
  ['BAT-L5420', 'Dell Latitude 5420 battery pack', 16800], ['BAT-E14', 'ThinkPad E14 battery pack', 18900],
  ['BAT-X515', 'ASUS VivoBook X515 battery pack', 16600], ['BAT-A54', 'Galaxy A54 battery', 9200],
  ['BAT-RN12', 'Redmi Note 12 battery', 7400], ['BAT-IP13', 'iPhone 13 battery', 15500],
  ['LCD-IP13', 'iPhone 13 OLED display assembly', 42900], ['LCD-A54', 'Galaxy A54 AMOLED display assembly', 32900],
  ['LCD-RN12', 'Redmi Note 12 display assembly', 20500], ['LCD-E5570', 'Latitude E5570 FHD panel', 21900],
  ['KB-THINK', 'ThinkPad T480 backlit keyboard', 11500], ['KB-X515', 'ASUS VivoBook X515 keyboard', 8400],
  ['FAN-NITRO', 'Acer Nitro 5 GPU cooling fan', 9800], ['FAN-120', '120 mm PWM desktop fan', 3600],
  ['THERM-PAD', '1 mm thermal pad sheet', 2900], ['PSU-750G', '750 W Gold modular power supply', 31800],
  ['CMOS-2032', 'CR2032 CMOS battery with lead', 900], ['SATA-CBL', 'Locking SATA data cable', 1200],
  ['USBC-IP15', 'iPhone 15 USB-C flex cable', 14500], ['FUSE-IN', 'Input fuse assortment', 1850],
  ['ESD-USB', 'USB ESD protection diode pack', 2100], ['CLEAN-IPA', 'Electronics cleaning supplies kit', 4700],
]

// Category, brand, model, confirmed fault, symptom variants, bench guidance,
// labour in LKR, typical bench minutes, technician index and compatible part index.
export const cases = [
  ['laptop', 'Dell', 'Inspiron 15', 'DC input failure', [
    'Laptop not turning on. No charging light with a compatible charger.',
    'No power at all when pressing the power button. The charging LED stays off.',
    'The laptop will not turn on. Known good Dell charger gives no charging light.',
  ], 'Check a known compatible adapter, inspect the DC jack and measure input voltage on an isolated bench.', 3900, 75, 0, 0],
  ['laptop', 'ASUS', 'VivoBook X515', 'Motherboard power-rail short', [
    'Laptop shuts off the adapter light when connected and will not power on.',
    'The charger LED goes out on insertion. No power after a recent surge.',
    'Board draws unusually high current on power input and immediately trips protection.',
  ], 'Disconnect the battery and verify the input rail before component-level diagnosis by a qualified technician.', 14900, 180, 0, 1],
  ['laptop', 'HP', 'Victus 15', 'Cooling fan failure', [
    'Laptop overheats and shuts down while gaming. Fan rattles under load.',
    'CPU temperature spikes and the laptop powers off during rendering.',
    'Cooling fan is noisy, airflow is weak, and games throttle after ten minutes.',
  ], 'Inspect vents and fan tachometer, renew thermal compound and log temperatures under a controlled load.', 5100, 105, 1, 2],
  ['laptop', 'Lenovo', 'ThinkPad E14', 'Internal LCD failure', [
    'Laptop display flickers then goes black. HDMI output works normally.',
    'External screen is fine but the built-in LCD shows vertical lines.',
    'Internal screen has intermittent bands and backlight; an external monitor is stable.',
  ], 'Confirm external output, check the display cable and compare the panel specification before replacing it.', 4600, 110, 1, 3],
  ['laptop', 'Apple', 'MacBook Pro 13 A2338', 'Battery wear', [
    'Battery percentage drops abruptly and the MacBook switches off unplugged.',
    'MacBook shows service recommended and runtime is under an hour.',
    'Battery will not hold charge despite normal operation on the power adapter.',
  ], 'Check cycle count and battery condition, then verify charging and sleep after replacement.', 6400, 100, 1, 4],
  ['laptop', 'Acer', 'Aspire A315', 'Keyboard matrix failure', [
    'Several keys are dead and some repeats occur. A USB keyboard works.',
    'Internal keyboard drops the spacebar and enter; external keyboard is fine.',
    'Multiple adjacent laptop keys stopped responding without an operating system error.',
  ], 'Test external input, inspect the ribbon and run a full key test after replacement.', 4300, 85, 1, 5],
  ['mobile', 'Samsung', 'Galaxy A54', 'USB-C charging port failure', [
    'Phone charges only when the USB-C plug is held at an angle.',
    'Charging cuts in and out with two tested cables and the connector feels loose.',
    'Samsung phone has intermittent USB-C charging and fails USB data detection.',
  ], 'Test with a verified cable, inspect the USB-C connector and confirm charge current after fitting.', 4200, 65, 2, 6],
  ['mobile', 'Apple', 'iPhone 12', 'Battery protection failure', [
    'iPhone no power after battery drained. Charger shows low current and no boot.',
    'iPhone shuts down at 30 percent, then will not turn on even with a verified cable.',
    'Phone is completely unresponsive after repeated abrupt battery shutdowns.',
  ], 'Check for liquid damage and verify charger draw and battery condition before board work.', 6300, 95, 3, 7],
  ['laptop', 'Lenovo', 'IdeaPad 3', 'Storage drive failure', [
    'Laptop cannot boot. SSD intermittently disappears from BIOS.',
    'Windows freezes then reports no boot device; disk diagnostics return errors.',
    'Storage drive is missing at startup and files were slow to open before failure.',
  ], 'Record consent for data handling, check drive health and verify the replacement SSD and boot order.', 6900, 145, 6, 8],
  ['laptop', 'Dell', 'Latitude 5420', 'Memory capacity upgrade', [
    'Laptop slows down when several browser tabs are open. Customer requests additional RAM.',
    'High memory usage when running spreadsheets, request 8 GB RAM upgrade.',
    'System memory is continuously near capacity during office multitasking.',
  ], 'Verify RAM type and slot availability, then run an extended memory test.', 3200, 45, 1, 9],
  ['desktop', 'Custom', 'Ryzen 5 Gaming PC', 'Desktop PSU failure', [
    'Gaming PC makes a click and will not power on after an outage.',
    'Desktop powers off under load and a known good PSU restores startup.',
    'No standby power on the desktop after a surge. No fans or motherboard lights.',
  ], 'Check external power and test with a suitable known-good supply. Verify stability under load.', 5700, 95, 4, 10],
  ['tablet', 'Samsung', 'Galaxy Tab A8', 'Tablet digitizer failure', [
    'Tablet screen cracked after a fall and touch is dead on one half.',
    'Galaxy Tab shows a picture but cannot register touches below the crack.',
    'Tablet display is visible, but its damaged glass produces ghost touches.',
  ], 'Inspect the frame and test display, touch grid and sleep/wake after reassembly.', 6200, 105, 7, 11],
  ['laptop', 'HP', 'ProBook 440 G8', 'Operating system boot corruption', [
    'Windows gets stuck in automatic repair after an update. Customer requests reinstall.',
    'Laptop boots to recovery every time but storage health passes.',
    'Windows installation fails to start after an interrupted update and startup repair loops.',
  ], 'Confirm backup consent, verify drive health and install Windows and drivers from trusted media.', 5800, 120, 5, null],
  ['mobile', 'Xiaomi', 'Redmi Note 12', 'Liquid contamination', [
    'Phone was caught in rain. Charging stopped and there is moisture around the port.',
    'Redmi stopped charging after a spill and the connector shows residue.',
    'Liquid exposure preceded intermittent charging and inconsistent USB detection.',
  ], 'Leave the phone powered off and inspect contamination before any powered bench tests.', 6100, 115, 2, 13],
  ['desktop', 'Dell', 'OptiPlex 7090', 'Software driver conflict', [
    'The desktop repeatedly blue screens after a graphics driver update.',
    'Desktop crashes when the display driver loads, but safe mode remains stable.',
    'PC restarts at login after a driver change and works in safe mode.',
  ], 'Capture the error code, verify stability in safe mode and retest with a known compatible driver.', 4700, 90, 5, null],
]

export const supplementalKnowledge = [
  ['laptop', 'DC jack intake checks', 'Record indicator behaviour with a verified compatible adapter and inspect the connector for movement.'],
  ['laptop', 'Laptop motherboard power triage', 'Document the adapter rating and symptoms before isolating power and escalating for board-level inspection.'],
  ['laptop', 'Laptop overheating tests', 'Record idle and load temperatures before and after cooling service. Check the fan and air path.'],
  ['laptop', 'Intermittent laptop display checklist', 'Compare internal and external video before ordering a panel. Note whether lid position affects the issue.'],
  ['laptop', 'MacBook battery acceptance', 'Record cycle count and repeat charge, unplugged operation and sleep tests after fitting.'],
  ['laptop', 'Keyboard replacement acceptance', 'Verify all keys, modifiers, brightness controls and backlight before closing the case.'],
  ['mobile', 'Smartphone USB-C charging intake', 'Compare charging and data transfer with a verified cable before ordering a port assembly.'],
  ['mobile', 'iPhone no-power intake', 'Record the customer history and power symptoms. Escalate for board-level diagnosis after ordinary power checks.'],
  ['laptop', 'SSD migration and consent', 'Ask for backup authorisation and record drive health before migration. Verify the target boot order.'],
  ['laptop', 'RAM compatibility and memory tests', 'Match generation, form factor and supported capacity. Record a memory test before release.'],
  ['desktop', 'Gaming desktop PSU compatibility', 'Check supply capacity, connectors and cable compatibility before fitting. Retest under an appropriate load.'],
  ['tablet', 'Tablet touch grid quality check', 'Check touch across the full panel, brightness, speaker and sleep/wake after reassembly.'],
  ['laptop', 'Windows installation and data handling', 'Record data handling consent, use trusted installation media and verify the installed drivers.'],
  ['mobile', 'Water-damaged device handling', 'Keep the unit powered off and document liquid indicators and visible damage during intake.'],
  ['desktop', 'Windows graphics driver troubleshooting', 'Capture the fault code, compare safe-mode behaviour and verify stability with a compatible driver.'],
]

# KILOZED ESP32 Tool

Tests ESP32 development boards, KZ-00024, and flashes them with the ZX-Wespi video firmware to make KZ-00025, from a web page in Chrome or Edge. The page is static: the test runs in the browser, on the computer the board is plugged into.

**Status:** the operator page runs locally. It is not deployed, and the customer page is not made yet.

## Run It

```sh
npm install
npm run firmware   # download the approved firmware and check it
npm start          # build, and open at http://localhost:8032
```

`npm test` runs the test logic against simulated boards, good and faulty.

## What It Checks

The checks are those of the [incoming inspection](https://github.com/KILOZED/zx-wespi-carrier/blob/main/docs/production-testing.md) in KILOZED/zx-wespi-carrier, whose `tools/esp32_intake.py` is the reference: a change to one is made to both. The page also checks the chip type.

| Result | Meaning |
| --- | --- |
| PASS | Every check passed. |
| FAIL | The board is wrong or faulty. It goes in the reject box. |
| TRY AGAIN | The connection failed, which may be the cable. |
| HOLD | It failed to connect or complete three times. |

The test erases the board. eFuses are only read, never burned.

Results are kept in the browser until they are saved to a CSV file. Clearing the browser's data deletes them.

## Files

| File | Content |
| --- | --- |
| `src/inspect.js` | The test. No browser or USB code. |
| `src/board.js` | The connection to a board, through esptool-js. |
| `src/firmware.js` | The approved firmware: files, addresses, and checksums. |
| `src/records.js` | Results and their export. |
| `src/operator.js`, `public/` | The operator page. |

The firmware is not kept in this repository. The build refuses files whose checksum differs from `src/firmware.js`, and the page checks them again before each flash.

## Software Used

[esptool-js](https://github.com/espressif/esptool-js) by Espressif, Apache License 2.0, at a fixed version. The build writes its license, and those of its dependencies, to `licenses.txt`. The firmware is by the ZX Team, under the GNU General Public License v3.0; the page links to its source.

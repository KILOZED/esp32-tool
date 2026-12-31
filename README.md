# KILOZED ESP32 Tool

Two web pages for the ESP32 of the ZX-Wespi carrier, for Chrome or Edge. They are static: everything runs in the browser, on the computer the board is plugged into.

| Page | For | What it does |
| --- | --- | --- |
| Operator | KILOZED production | Tests ESP32 boards, KZ-00024, and can flash them to make KZ-00025. |
| Flash | Customers | Flashes an ESP32 with the ZX-Wespi video firmware, for kit KZ-00026 or a board of their own. |

**Status:** both run locally. Neither is deployed.

## Run It

```sh
npm install
npm run firmware   # download the approved firmware and check it
npm start          # build and serve at http://localhost:8032/operator/ and /flash/
```

`npm test` runs the logic of both pages against simulated boards, good and faulty.

`npm run build` writes each page to a folder of its own, `dist/operator/` and `dist/flash/`. Deploy each folder as a whole, over HTTPS, to its own site. The operator page erases boards and does not belong on a public site.

To update the customer page on the KILOZED site, commit here first, then copy it into the landing page repository and commit it there:

```sh
npm run build && rsync -a --delete dist/flash/ ../landing-page/flash/
```

## What the Operator Page Checks

The checks are those of the incoming inspection in the ZX-Wespi carrier's repository, which is not public yet. Its script, `tools/esp32_intake.py`, is the reference: a change to one is made to both. The page also checks the chip type.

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
| `src/flash.js` | Flashing for customers. |
| `src/board.js` | The connection to a board, through esptool-js. |
| `src/firmware.js` | The approved firmware: files, addresses, and checksums. |
| `src/records.js` | Results and their export. |
| `src/operator.js`, `public/operator/` | The operator page. |
| `src/customer.js`, `public/flash/` | The customer page. |

The firmware is not kept in this repository. The build refuses files whose checksum differs from `src/firmware.js`, and the pages check them again before each flash.

## Software Used

[esptool-js](https://github.com/espressif/esptool-js) by Espressif, Apache License 2.0, at a fixed version. The build writes its license, and those of its dependencies, to `licenses.txt`. The firmware is by the ZX Team, under the GNU General Public License v3.0; the page links to its source.

## License

The code is licensed under the [MIT License](LICENSE). The license does not grant any rights to the KILOZED name or logo. The firmware and the software listed above keep their own licenses.

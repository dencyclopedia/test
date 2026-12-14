Content from the zip file `corpus/synthetic/zip-nested-mixed.zip`:

## File: inner/bundle.zip

Content from the zip file `bundle.zip`:

## File: data.csv

| station | rainfall_mm | notes |
| --- | --- | --- |
| Alpha | 412.5 | Battery, low |
| Bravo | 388.0 | OK \| stable |
| Charlie | 451.3 | café |

## File: notes.txt

Plain text notes.
Second line with unicode: café 東京.

## File: chart.png

ImageSize: 640x360

## File: nested/data.json

{
  "station": "Alpha",
  "readings": [
    {
      "date": "2026-03-01",
      "mm": 412.5
    }
  ],
  "ok": true
}

## File: data.csv

| station | rainfall_mm | notes |
| --- | --- | --- |
| Alpha | 412.5 | Battery, low |
| Bravo | 388.0 | OK \| stable |
| Charlie | 451.3 | café |
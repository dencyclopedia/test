Content from the zip file `corpus/synthetic/zip-nested-mixed.zip`:

## File: docs/report.docx

Pilot Report: Field Station Alpha

# 1. Summary

This report covers **three sites** during *spring 2026* <u>with underlined</u> ~~and struck text.~~

## 1.1 Key findings

* Rainfall rose 12% year on year
* Sensor uptime reached 99.2%
* Two stations need new batteries
* Nested item under batteries

## 1.2 Next steps

1. Order batteries
2. Recalibrate sensors
3. Publish dataset

# 2. Measurements

|  |  |  |  |
| --- | --- | --- | --- |
| Station | Rainfall (mm) | Uptime | Notes |
| Alpha | 412.5 | 99.2% | Battery low |
| Bravo | 388.0 | 97.8% | OK | stable |
| Charlie | 451.3 | 99.9% | New sensor |

## 2.1 Chart

![](data:image/png;base64...)

Figure 1: Quarterly revenue chart.

### 3. Deep heading level three

Contact: hello@example.org — see https://example.org/data for the dataset. Unicode check: café, naïve, 東京, Ω, emoji 🙂.

## File: inner/bundle.zip

Content from the zip file `bundle.zip`:

## File: report.docx

Pilot Report: Field Station Alpha

# 1. Summary

This report covers **three sites** during *spring 2026* <u>with underlined</u> ~~and struck text.~~

## 1.1 Key findings

* Rainfall rose 12% year on year
* Sensor uptime reached 99.2%
* Two stations need new batteries
* Nested item under batteries

## 1.2 Next steps

1. Order batteries
2. Recalibrate sensors
3. Publish dataset

# 2. Measurements

|  |  |  |  |
| --- | --- | --- | --- |
| Station | Rainfall (mm) | Uptime | Notes |
| Alpha | 412.5 | 99.2% | Battery low |
| Bravo | 388.0 | 97.8% | OK | stable |
| Charlie | 451.3 | 99.9% | New sensor |

## 2.1 Chart

![](data:image/png;base64...)

Figure 1: Quarterly revenue chart.

### 3. Deep heading level three

Contact: hello@example.org — see https://example.org/data for the dataset. Unicode check: café, naïve, 東京, Ω, emoji 🙂.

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
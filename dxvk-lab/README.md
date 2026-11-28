# dxvk-lab (dxvk.dev test lab)

Reproducible software-GPU tests for dxvk.dev, run by `.github/workflows/dxvk-lab.yml`. Machines have no GPU:
Linux uses Wine + Mesa lavapipe, Windows Server uses WARP and lavapipe. Frame rates show relative CPU cost only.
DXVK is downloaded from the official releases during each run. Results: `results/<run>/...`.

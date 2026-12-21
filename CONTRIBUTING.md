# Contributing

Please report the release version, browser, measurement method, calibration, expected behavior and observed result. For a tracking issue, identify the frame and distinguish a location mismatch from a contour or filtering issue.

Use the [synthetic examples](examples/) where possible. Keep private microscope images, sample identifiers, acquisition times, internal paths and unreviewed exports out of public issues and pull requests. Exports can contain filenames, hashes, acquisition times, coordinates and original image pixels.

1. Build with `python build.py`. Keep generated distributions and local exports outside version control.
2. Run the [browser and export checks](docs/validation.md). Describe the environment and any checks you could not run.
3. Explain changes in measurement definitions separately from display changes. Include a synthetic regression case. Document licensing and provenance for new assets.

Please use a private reporting channel for sensitive issues.

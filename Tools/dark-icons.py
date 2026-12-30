"""Generate dark SVGs from the regular Tripous icons. No build dependency."""

from pathlib import Path

ICONS = Path(__file__).resolve().parents[1] / "TripousJS.Assets/wwwroot/images/icons"
DARK = {
    "#36536e": "#edf3fa",
    "#1667b2": "#7cc4ff",
    "#00835c": "#54dfb0",
    "#ae6200": "#ffcb6b",
    "#ce374b": "#ff868d",
}

(ICONS / "dark").mkdir(exist_ok=True)
for svg in sorted(ICONS.glob("*.svg")):
    lines = svg.read_text().splitlines(keepends=True)
    content = "".join(line for line in lines if 'stroke="#f4f9ff"' not in line)
    for light, dark in DARK.items():
        content = content.replace(light, dark)
    (ICONS / "dark" / svg.name).write_text(content, newline="\n")

"""Render the static pilot review map without a basemap or network connection."""

import numpy as np
import rasterio
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.collections import LineCollection
from matplotlib.colors import PowerNorm
from matplotlib.figure import Figure
from rasterio.plot import plotting_extent


def plot_terrain(path, folder, lines, river, outlet_xy, basin, threshold):
    fig = Figure(figsize=(9, 7.6), facecolor="white")
    FigureCanvasAgg(fig)
    left, right = fig.subplots(1, 2)
    fig.subplots_adjust(left=0.05, right=0.91, top=0.85, bottom=0.19, wspace=0.19)
    for ax, name, cmap, title, unit in (
        (left, "dem", "Greys", "Relieve y cauces", "Altitud (m)"),
        (right, f"hand-{threshold:g}km2", "viridis", "Altura sobre el drenaje", "HAND (m)"),
    ):
        with rasterio.open(folder / (name + ".tif")) as src:
            values = src.read(1, masked=True)
            extent = plotting_extent(src)
        norm = PowerNorm(gamma=0.5, vmin=0, vmax=float(values.max())) if ax is right else None
        artist = ax.imshow(
            values,
            extent=extent,
            cmap=cmap,
            norm=norm,
            interpolation="nearest",
            alpha=1 if ax is right else 0.65,
        )
        ax.set_title(title, loc="left", fontsize=13, fontweight="bold")
        ax.set_axis_off()
        bar = fig.colorbar(artist, ax=ax, orientation="horizontal", fraction=0.04, pad=0.025)
        bar.set_label(unit)
    left.add_collection(
        LineCollection(
            [np.asarray(line.coords) for line in lines],
            colors="#1688ad",
            linewidths=1.05,
            label="Red derivada",
        )
    )
    left.plot(*river.xy, color="#632e86", linestyle="--", linewidth=1.2, label="Río Damas en OSM")
    left.plot(*outlet_xy, "D", markersize=5, color="#24212c", label="Salida del cálculo")
    xmin, ymin, xmax, ymax = basin.bounds
    for ax in (left, right):
        ax.set(xlim=(xmin - 350, xmax + 350), ylim=(ymin - 600, ymax + 300), aspect="equal")
        x, y = xmin, ymin - 350
        ax.plot([x, x + 1000], [y, y], color="#222831", linewidth=2.5)
        ax.text(x + 500, y + 80, "1 km", ha="center", fontsize=8)
    left.legend(loc="upper right", fontsize=8, frameon=False)
    fig.text(0.05, 0.95, "Río Damas · Alluriquín", weight="bold", fontsize=20)
    fig.text(
        0.05,
        0.91,
        f"Cuenca exploratoria de {basin.area / 1e6:.2f} km² · malla de 30 m · norte arriba".replace(
            ".", ","
        ),
        fontsize=11,
    )
    fig.text(
        0.05,
        0.072,
        f"El drenaje se inicia con {threshold:g} km² de área aportante. "
        "HAND expresa una diferencia de altura del terreno.",
        fontsize=9,
    )
    fig.text(
        0.05,
        0.044,
        "Copernicus GLO-30 y © OpenStreetMap contributors · WGS 84 / UTM 17S",
        fontsize=8,
        color="#464b58",
    )
    fig.savefig(path, dpi=160)

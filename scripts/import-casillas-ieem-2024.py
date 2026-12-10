"""Convert the public SIGE 2024 Tecámac table into the versioned read-only catalog.

Input: HTML returned by POST to the source endpoint with MG=IDMUN, PADRE=IDMUN,
ID=82. Does not query databases or import names of electoral officials.
"""
import argparse
from collections import Counter
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re


class TableParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows, self.row, self.cell = [], [], None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.row = []
        if tag == "td":
            self.cell = []

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag == "td":
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        if tag == "tr" and self.row:
            self.rows.append(self.row)


def convert(raw, consulted):
    parser = TableParser()
    parser.feed(raw.decode("utf-8"))
    records, seen = [], set()
    for row in parser.rows:
        if len(row) != 5 or row[1] != "82 TECAMAC":
            raise ValueError("Unexpected table structure or municipality")
        district, section, code, address = int(row[0].split()[0]), int(row[2]), row[3], row[4]
        if district not in (22, 33) or not re.fullmatch(r"B|C[1-9]\d*|E[1-9]\d*(C[1-9]\d*)?|S[1-9]\d*", code) or not address:
            raise ValueError("Invalid polling station")
        key = f"{section}-{code}"
        if key in seen:
            raise ValueError(f"Duplicate polling station: {key}")
        seen.add(key)
        kind = "EC" if code.startswith("E") and "C" in code else code[0]
        records.append({"id": key, "seccion": section, "distritoLocal": district,
                        "casilla": code, "tipo": kind, "domicilio": address})
    # Historical controls independently reconciled against the municipal memory.
    if len(records) != 599 or len({r["seccion"] for r in records}) != 197:
        raise ValueError("The source no longer reconciles with the verified 2024 catalog")
    if Counter(r["tipo"] for r in records) != {"B": 197, "C": 376, "E": 4, "EC": 20, "S": 2}:
        raise ValueError("Unexpected distribution of polling station types")
    return {
        "schemaVersion": 1, "proceso": 2024, "municipio": "Tecámac", "claveMunicipio": 82,
        "fechaConsulta": consulted,
        "fuente": "IEEM · SIGE 2024 · Ubicación de casillas",
        "urlFuente": "https://dorganizacion.ieem.org.mx/SIGE2024/ubicacion/casillas.php",
        "endpointFuente": "https://dorganizacion.ieem.org.mx/SIGE2024/ubicacion/php/extraerTablaUC.php",
        "parametrosFuente": {"MG": "IDMUN", "PADRE": "IDMUN", "ID": "82"},
        "sha256Fuente": sha256(raw).hexdigest(),
        "casillas": sorted(records, key=lambda r: (r["seccion"], r["casilla"])),
    }


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("html", type=Path)
    args.add_argument("--consultado", required=True, help="YYYY-MM-DD, date of source consultation")
    args.add_argument("--salida", type=Path, required=True)
    options = args.parse_args()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", options.consultado):
        raise ValueError("Use YYYY-MM-DD for the consultation date")
    catalog = convert(options.html.read_bytes(), options.consultado)
    options.salida.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"casillas": len(catalog["casillas"]), "secciones": 197, "sha256Fuente": catalog["sha256Fuente"]}))

"""Importa el cruce histórico de RC para consulta local, sin consultar enlaces.

COMPLETO es la base. Los CSV distritales sólo la contrastan. Una coincidencia
exacta con un enlace de asistencia registra evidencia, nunca verifica la foto
ni demuestra asistencia. No se infiere ausencia a partir de datos faltantes.
"""

import argparse
from collections import Counter, defaultdict
import csv
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import tempfile
import unicodedata
from urllib.parse import parse_qs, urlsplit


PROJECT_ROOT = Path(__file__).resolve().parents[1]
CATALOG_PATH = PROJECT_ROOT / "src/data/casillasTecamac2024.json"
ACTAS_DIRECTORY = "ACTAS ESCRUTINIO Y COMPUTO (AEC)"
BASE_FILES = (
    ("base", "BASES/REPRESENTANTES DE CASILLA COMPLETO.csv"),
    ("distrito-5", "BASES/REPRESENTANTES DE CASILLA DTTO 5.csv"),
    ("distrito-20", "BASES/REPRESENTANTES DE CASILLA DTTO 20.csv"),
)
EVIDENCE_FILES = (
    ("evidencia-rcs", "CORTES DE EVIDENCIAS/EVIDENCIAS RCS 11 DE JUNIO.csv"),
    ("evidencia-final", "CORTES DE EVIDENCIAS/EVIDENCIAS CORTE DEL 11 DE JUNIO FINAL.csv"),
)
BASE_COLUMNS = {
    "SECCION", "DISTRITO FEDERAL", "CASILLA", "NOMBRE", "TIPO DE RC",
    "CALIDAD DE REPRESENTADOR", "CALIDAD DE REPRESENTACION", "ESTATUS", "ACREDITACION",
}
EVIDENCE_COLUMNS = {
    "TIMESTAMP", "SECCION", "CASILLA", "TIPO DE REPRESENTANTE DE CASILLA",
    "FOTO DE ASISTENCIA EN LA CASILLA", "NOMBRE COMPLETO DEL REPRESENTANTE DE CASILLA",
}
CARGOS = {
    "PROPIETARIO 1": ("RC1", "Propietario 1"),
    "PROPIETARIO 2": ("RC2", "Propietario 2"),
    "SUPLENTE 1": ("RC3", "Suplente 1"),
    "SUPLENTE 2": ("RC4", "Suplente 2"),
}
ACTA_PATTERN = re.compile(
    r"AEC2024_CM082_([0-9]+)_(B1?|C[0-9]+|E[0-9]+(?:C[0-9]+)?|S[0-9]+)\.pdf", re.I
)


def normalize_text(value):
    """Normalización exacta: no cambia orden, puntuación ni similitud de nombres."""
    plain = "".join(char for char in unicodedata.normalize("NFKD", str(value or ""))
                    if not unicodedata.combining(char))
    return " ".join(plain.upper().split())


def normalize_casilla(value):
    code = "".join(normalize_text(value).split())
    if code in ("B", "B1"):
        return "B"
    match = re.fullmatch(r"([CES])0*([1-9][0-9]*)(?:C0*([1-9][0-9]*))?", code)
    if not match or (match[3] and match[1] != "E"):
        return None
    return f"{match[1]}{int(match[2])}" + (f"C{int(match[3])}" if match[3] else "")


def positive_integer(value):
    value = str(value or "").strip()
    return int(value) if re.fullmatch(r"[0-9]+", value) and int(value) > 0 else None


def casilla_id(section, casilla):
    return f"{section}-{casilla}" if section and casilla else None


def normalize_rc(value):
    code = "".join(normalize_text(value).split())
    return code if re.fullmatch(r"RC[1-4]", code) else None


def attendance_url(value):
    """Permite un enlace HTTPS de archivo en Drive sin visitarlo ni descargarlo."""
    value = str(value or "").strip()
    if not value or any(char.isspace() or ord(char) < 32 for char in value):
        return None
    try:
        parsed = urlsplit(value)
        if (parsed.scheme != "https" or parsed.hostname != "drive.google.com"
                or parsed.username or parsed.password or parsed.port not in (None, 443)
                or parsed.fragment):
            return None
        if re.fullmatch(r"/file/d/[A-Za-z0-9_-]+(?:/view)?", parsed.path):
            return value
        ids = parse_qs(parsed.query).get("id", [])
        if (parsed.path in ("/open", "/uc") and len(ids) == 1
                and re.fullmatch(r"[A-Za-z0-9_-]+", ids[0])):
            return value
    except ValueError:
        pass
    return None


def read_rows(path, allowed_columns, required_columns):
    """Descarta columnas ajenas al cruce antes de conservar filas en memoria."""
    records, empty_rows = [], 0
    with path.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        headers = {normalize_text(header) for header in reader.fieldnames or []}
        if not required_columns.issubset(headers):
            raise ValueError(f"Columnas requeridas incompletas en {path.name}")
        for row_number, raw in enumerate(reader, start=2):
            if None in raw:
                raise ValueError(f"CSV con columnas excedentes en {path.name}, fila {row_number}")
            selected = {normalize_text(key): (value or "").strip()
                        for key, value in raw.items() if normalize_text(key) in allowed_columns}
            if not any(selected.values()):
                empty_rows += 1
                continue
            records.append((row_number, selected))
    return records, empty_rows


def base_record(row, row_number, catalog_ids):
    section = positive_integer(row.get("SECCION"))
    casilla = normalize_casilla(row.get("CASILLA"))
    key = casilla_id(section, casilla)
    raw_cargo = row.get("CALIDAD DE REPRESENTADOR") or row.get("CALIDAD DE REPRESENTACION", "")
    cargo_key = normalize_text(raw_cargo).replace("PROPIETARIA/O", "PROPIETARIO")
    cargo_rc, cargo = CARGOS.get(cargo_key, (None, raw_cargo))
    rc = normalize_rc(row.get("TIPO DE RC")) or cargo_rc
    return {
        "id": f"base:{row_number}", "sourceRow": row_number,
        "seccion": section, "casilla": casilla, "casillaId": key,
        "distritoFederal": positive_integer(row.get("DISTRITO FEDERAL")),
        "rc": rc, "cargo": cargo, "nombre": row.get("NOMBRE", ""),
        "acreditacion": row.get("ACREDITACION", ""), "estatusOrigen": row.get("ESTATUS", ""),
        "ambito": "sin_asignacion" if not key else "catalogo" if key in catalog_ids else "fuera_catalogo",
        "asistencia": "sin_confirmar", "evidenciaIds": [], "revisionIds": [],
    }


def comparison_key(record):
    return (record["distritoFederal"], record["casillaId"], normalize_text(record["nombre"]),
            record["rc"], normalize_text(record["cargo"]), normalize_text(record["acreditacion"]),
            normalize_text(record["estatusOrigen"]))


def cross_evidence(records, evidence_rows):
    """Relaciona sólo identidades exactas; los candidatos quedan en revisión."""
    by_name, by_slot = defaultdict(list), defaultdict(list)
    for record in records:
        name = normalize_text(record["nombre"])
        if name:
            by_name[name].append(record)
        if record["casillaId"] and record["rc"]:
            by_slot[(record["casillaId"], record["rc"])].append(record)
    evidence, url_counts = [], Counter()
    for source, row_number, row in evidence_rows:
        section = positive_integer(row.get("SECCION"))
        casilla = normalize_casilla(row.get("CASILLA"))
        key = casilla_id(section, casilla)
        rc = normalize_rc(row.get("TIPO DE REPRESENTANTE DE CASILLA"))
        name = row.get("NOMBRE COMPLETO DEL REPRESENTANTE DE CASILLA", "")
        raw_url = row.get("FOTO DE ASISTENCIA EN LA CASILLA", "")
        url = attendance_url(raw_url)
        url_counts["validas" if url else "rechazadas" if raw_url else "vacias"] += 1
        item = {
            "id": f"{source}:{row_number}", "source": source, "row": row_number,
            "timestamp": row.get("TIMESTAMP", ""), "nombre": name,
            "seccion": section, "casilla": casilla, "casillaId": key, "rc": rc,
            "url": url, "clasificacion": "sin_coincidencia", "recordId": None,
        }
        name_matches = by_name.get(normalize_text(name), [])
        slot_matches = by_slot.get((key, rc), []) if key and rc else []
        exact = [record for record in name_matches if record in slot_matches]
        # A homonym or duplicated base assignment must not silently become an identity.
        if len(exact) == 1 and len(name_matches) == 1:
            record = exact[0]
            item.update(clasificacion="exacta", recordId=record["id"])
            record["evidenciaIds"].append(item["id"])
            if url:
                record["asistencia"] = "evidencia_registrada"
        else:
            if name_matches:
                item["clasificacion"] = "asignacion_distinta"
            elif slot_matches:
                item["clasificacion"] = "nombre_distinto"
            # recordId stays null: a review candidate is never an adjudicated match.
            for record in {record["id"]: record for record in name_matches + slot_matches}.values():
                record["revisionIds"].append(item["id"])
        evidence.append(item)
    return evidence, url_counts


def read_actas(directory, catalog_ids):
    actas, unassigned, manifest = [], [], {}
    if not directory.is_dir():
        raise ValueError("No se encontró la carpeta de actas requerida")
    for path in sorted(directory.iterdir()):
        if path.suffix.lower() != ".pdf" or not path.is_file():
            continue
        match = ACTA_PATTERN.fullmatch(path.name)
        key = casilla_id(positive_integer(match[1]), normalize_casilla(match[2])) if match else None
        if not key or key not in catalog_ids or path.is_symlink():
            unassigned.append(path.name)
            continue
        if key in manifest:
            raise ValueError(f"Más de un acta para la casilla {key}; requiere revisión")
        actas.append({"casillaId": key, "archivo": path.name})
        manifest[key] = path.name
    return actas, unassigned, {"actasDirectory": str(directory.resolve()), "actas": manifest}


def build_historico(source_dir, catalog_path=CATALOG_PATH):
    source_dir = Path(source_dir).expanduser().resolve()
    catalog = json.loads(Path(catalog_path).read_text(encoding="utf-8"))
    catalog_ids = {row["id"] for row in catalog["casillas"]}
    sources, base_sets, evidence_rows, blank_rows = [], {}, [], {}
    for source, filename in BASE_FILES:
        rows, blanks = read_rows(source_dir / filename, BASE_COLUMNS, {"NOMBRE", "SECCION", "CASILLA"})
        base_sets[source] = [base_record(row, number, catalog_ids) for number, row in rows]
        sources.append({"id": source, "file": filename, "records": len(rows)})
        blank_rows[source] = blanks
    records = base_sets["base"]
    for source, filename in EVIDENCE_FILES:
        rows, blanks = read_rows(source_dir / filename, EVIDENCE_COLUMNS,
                                {"NOMBRE COMPLETO DEL REPRESENTANTE DE CASILLA", "SECCION", "CASILLA",
                                 "TIPO DE REPRESENTANTE DE CASILLA", "FOTO DE ASISTENCIA EN LA CASILLA"})
        evidence_rows.extend((source, number, row) for number, row in rows)
        sources.append({"id": source, "file": filename, "records": len(rows)})
        blank_rows[source] = blanks
    evidence, urls = cross_evidence(records, evidence_rows)
    actas, unassigned_actas, manifest = read_actas(source_dir / ACTAS_DIRECTORY, catalog_ids)
    sources.append({"id": "actas", "file": ACTAS_DIRECTORY, "records": len(actas) + len(unassigned_actas)})
    complete_counts = Counter(comparison_key(record) for record in records)
    district_records = base_sets["distrito-5"] + base_sets["distrito-20"]
    district_counts = Counter(comparison_key(record) for record in district_records)
    slots = defaultdict(set)
    for item in evidence:
        if item["casillaId"] and item["rc"]:
            slots[(item["casillaId"], item["rc"])].add(normalize_text(item["nombre"]))
    summary = {
        "totalRegistros": len(records),
        "conEvidenciaRegistrada": sum(record["asistencia"] == "evidencia_registrada" for record in records),
        "sinConfirmar": sum(record["asistencia"] == "sin_confirmar" for record in records),
        "conRevision": sum(bool(record["revisionIds"]) for record in records),
        "porAmbito": {key: sum(record["ambito"] == key for record in records)
                      for key in ("catalogo", "fuera_catalogo", "sin_asignacion")},
        "evidencias": {
            "total": len(evidence),
            "porClasificacion": {key: sum(item["clasificacion"] == key for item in evidence)
                                 for key in ("exacta", "asignacion_distinta", "nombre_distinto", "sin_coincidencia")},
            "urlsValidas": urls["validas"], "urlsVacias": urls["vacias"], "urlsRechazadas": urls["rechazadas"],
            "personasUnicas": len({normalize_text(item["nombre"]) for item in evidence if item["nombre"]}),
            "slotsConVariosNombres": sum(len(names) > 1 for names in slots.values()),
        },
        "casillasBase": len({record["casillaId"] for record in records if record["casillaId"]}),
        "actas": {"total": len(actas) + len(unassigned_actas), "asignadas": len(actas), "sinCasilla": len(unassigned_actas)},
        "comparacionDistritos": {
            "equivalentes": complete_counts == district_counts,
            "registrosCompleto": len(records), "registrosDistritos": len(district_records),
            "soloCompleto": sum((complete_counts - district_counts).values()),
            "soloDistritos": sum((district_counts - complete_counts).values()),
        },
        "filasVacias": blank_rows,
    }
    historical = {
        "schemaVersion": 1, "proceso": 2024,
        "generatedAt": datetime.now(timezone.utc).isoformat(), "sources": sources,
        "records": records, "evidencias": evidence, "actas": actas,
        "actasSinCasilla": unassigned_actas, "summary": summary,
    }
    return historical, manifest


def is_within(path, parent):
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def validate_output_dir(output_dir, project_root=PROJECT_ROOT):
    """Los datos sólo pueden salir a .local o a una ruta temporal explícita."""
    requested = Path(output_dir).expanduser().absolute()
    resolved = requested.resolve()
    project_root = Path(project_root).resolve()
    local_root = project_root / ".local"
    if is_within(requested, local_root):
        allowed = is_within(resolved, local_root)
    elif is_within(requested, project_root):
        allowed = False
    else:
        temp_roots = (Path("/tmp"), Path("/private/tmp"))
        allowed = any(is_within(requested, root) and is_within(resolved, root.resolve())
                      and resolved != root.resolve() for root in temp_roots)
    if not allowed:
        raise ValueError("La salida debe estar dentro de .local del proyecto o una subcarpeta explícita de /tmp")
    return resolved


def write_private_json(path, value):
    """Reemplazo atómico: el archivo temporal también nace con permiso 600."""
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent,
                                         prefix=".import-", suffix=".json", delete=False) as handle:
            temporary = Path(handle.name)
            os.fchmod(handle.fileno(), 0o600)
            json.dump(value, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
        temporary.replace(path)
    finally:
        if temporary and temporary.exists():
            temporary.unlink()


def save_historico(historical, manifest, output_dir, project_root=PROJECT_ROOT):
    output_dir = validate_output_dir(output_dir, project_root)
    local_root = Path(project_root).resolve() / ".local"
    if is_within(output_dir, local_root):
        local_root.mkdir(mode=0o700, exist_ok=True)
        local_root.chmod(0o700)
    output_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    output_dir.chmod(0o700)
    write_private_json(output_dir / "manifest.json", manifest)
    write_private_json(output_dir / "historico.json", historical)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, required=True, help="Carpeta con BASES, CORTES DE EVIDENCIAS y actas")
    parser.add_argument("--output-dir", type=Path, default=PROJECT_ROOT / ".local/defensa-voto")
    args = parser.parse_args()
    try:
        validate_output_dir(args.output_dir)
        historical, manifest = build_historico(args.source_dir)
        save_historico(historical, manifest, args.output_dir)
    except (OSError, ValueError, KeyError, csv.Error) as error:
        # Las excepciones sólo incluyen rutas/estructura; nunca filas personales.
        parser.exit(1, f"No se pudo importar el histórico: {error}\n")
    print(json.dumps(historical["summary"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

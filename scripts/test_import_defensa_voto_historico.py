"""Pruebas del cruce local con datos ficticios y sin consultar servicios."""

import csv
import importlib.util
import json
from pathlib import Path
import stat
import tempfile
import unittest


SPEC = importlib.util.spec_from_file_location("historico_importer", Path(__file__).with_name("import-defensa-voto-historico.py"))
importer = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(importer)


def record(name="Ángela Ejemplo", section="4188", casilla="B", rc="RC1", number=2):
    return importer.base_record({"NOMBRE": name, "SECCION": section, "CASILLA": casilla,
                                 "TIPO DE RC": rc, "DISTRITO FEDERAL": "5",
                                 "CALIDAD DE REPRESENTADOR": "PROPIETARIO 1"}, number, {"4188-B"})


def evidence(name="ANGELA EJEMPLO", section="4188", casilla="B1", rc="RC1", url="https://drive.google.com/open?id=FAKE_FILE_1"):
    return {"NOMBRE COMPLETO DEL REPRESENTANTE DE CASILLA": name, "SECCION": section,
            "CASILLA": casilla, "TIPO DE REPRESENTANTE DE CASILLA": rc,
            "FOTO DE ASISTENCIA EN LA CASILLA": url}


class HistoricalImportTests(unittest.TestCase):
    def test_normalization_preserves_identity_and_casilla_types(self):
        self.assertEqual(importer.normalize_text("  Ángela\t Ejemplo "), "ANGELA EJEMPLO")
        self.assertNotEqual(importer.normalize_text("Ejemplo Ángela"), importer.normalize_text("Ángela Ejemplo"))
        for raw, expected in {"b1": "B", "B": "B", "E1 C05": "E1C5", "E02": "E2", "C01": "C1", "S1": "S1"}.items():
            self.assertEqual(importer.normalize_casilla(raw), expected)
        for invalid in ("", "B2", "C0", "C1C2", "../B", "Mesa 1"):
            self.assertIsNone(importer.normalize_casilla(invalid))

    def test_only_exact_person_casilla_and_role_register_evidence(self):
        records = [record(), record("Bruno Ejemplo", casilla="C1", rc="RC2", number=3)]
        inputs = [evidence(), evidence("Bruno Ejemplo", rc="RC1"), evidence("Otra Persona"),
                  evidence("Sin Correspondencia", section="9999", casilla="C1")]
        found, _ = importer.cross_evidence(records, [("test", i + 2, item) for i, item in enumerate(inputs)])
        self.assertEqual([item["clasificacion"] for item in found],
                         ["exacta", "asignacion_distinta", "nombre_distinto", "sin_coincidencia"])
        self.assertEqual(found[0]["recordId"], "base:2")
        self.assertTrue(all(item["recordId"] is None for item in found[1:]))
        self.assertEqual(records[0]["asistencia"], "evidencia_registrada")
        self.assertEqual(records[1]["asistencia"], "sin_confirmar")
        self.assertEqual(records[1]["revisionIds"], ["test:3"])
        self.assertEqual(records[0]["revisionIds"], ["test:3", "test:4"])

    def test_duplicate_evidence_is_one_rc_and_missing_link_is_not_absence(self):
        records = [record(), record("Sin Enlace", casilla="C1", number=3), record("Sin Registro", number=4)]
        rows = [("test", 2, evidence()), ("test", 3, evidence(url="https://drive.google.com/open?id=FAKE_FILE_2")),
                ("test", 4, evidence("Sin Enlace", casilla="C1", url=""))]
        found, counts = importer.cross_evidence(records, rows)
        self.assertEqual(sum(r["asistencia"] == "evidencia_registrada" for r in records), 1)
        self.assertEqual(len(records[0]["evidenciaIds"]), 2)
        self.assertEqual(records[1]["asistencia"], "sin_confirmar")
        self.assertEqual(records[2]["asistencia"], "sin_confirmar")
        self.assertIsNone(found[2]["url"])
        self.assertEqual(counts["vacias"], 1)

    def test_homonyms_never_become_automatic_identity(self):
        records = [record(), record(casilla="C1", number=3)]
        found, _ = importer.cross_evidence(records, [("test", 2, evidence())])
        self.assertIsNone(found[0]["recordId"])
        self.assertTrue(all(r["asistencia"] == "sin_confirmar" for r in records))
        self.assertTrue(all(r["revisionIds"] == ["test:2"] for r in records))

    def test_catalog_ambit_does_not_reassign_historical_sections(self):
        self.assertEqual(record()["ambito"], "catalogo")
        self.assertEqual(record(section="9999")["ambito"], "fuera_catalogo")
        self.assertEqual(record(section="", casilla="")["ambito"], "sin_asignacion")
        self.assertIsNone(record(section="", casilla="")["casillaId"])

    def test_url_allowlist_rejects_credentials_external_hosts_and_multiple_links(self):
        for bad in ("http://drive.google.com/open?id=a", "https://drive.google.com.evil.test/open?id=a",
                    "https://person@drive.google.com/open?id=a", "javascript:alert(1)",
                    "https://drive.google.com/open?id=a https://drive.google.com/open?id=b",
                    "https://drive.google.com/open?id=a&id=b", "https://drive.google.com/open"):
            self.assertIsNone(importer.attendance_url(bad))
        self.assertEqual(importer.attendance_url("https://drive.google.com/file/d/FAKE/view?usp=sharing"),
                         "https://drive.google.com/file/d/FAKE/view?usp=sharing")

    def test_build_uses_complete_only_and_exports_minimal_data(self):
        with tempfile.TemporaryDirectory(dir="/private/tmp") as tmp:
            root = Path(tmp)
            catalog = root / "catalog.json"
            catalog.write_text(json.dumps({"casillas": [{"id": "4188-B"}]}), encoding="utf-8")
            base = {"NOMBRE": "Ángela Ejemplo", "SECCION": "4188", "CASILLA": "B",
                    "TIPO DE RC": "RC1", "CALIDAD DE REPRESENTADOR": "PROPIETARIO 1",
                    "CLAVE DE ELECTOR": "DO_NOT_EXPORT_ID", "Remuneración": "DO_NOT_EXPORT_PAYMENT"}
            ev = evidence()
            ev.update({"FOTO DE EVIDENCIA DEL VOTO": "DO_NOT_EXPORT_VOTE", "FOTO DE ASISTENCIA A LOS EVENTOS": "DO_NOT_EXPORT_EVENT"})
            for index, (_, filename) in enumerate(importer.BASE_FILES):
                self.write_csv(root / filename, base, [base] if index != 2 else [])
            for index, (_, filename) in enumerate(importer.EVIDENCE_FILES):
                self.write_csv(root / filename, ev, [ev] if index == 0 else [])
            actas = root / importer.ACTAS_DIRECTORY
            actas.mkdir()
            (actas / "AEC2024_CM082_4188_B1.pdf").write_bytes(b"not opened")
            (actas / "AEC2024_CM082_9999_Mesa_1.pdf").write_bytes(b"not opened")
            historical, manifest = importer.build_historico(root, catalog)
            self.assertEqual(len(historical["records"]), 1)
            self.assertTrue(historical["summary"]["comparacionDistritos"]["equivalentes"])
            self.assertEqual(historical["summary"]["conEvidenciaRegistrada"], 1)
            self.assertEqual(historical["summary"]["actas"], {"total": 2, "asignadas": 1, "sinCasilla": 1})
            self.assertEqual(manifest["actas"], {"4188-B": "AEC2024_CM082_4188_B1.pdf"})
            exported = json.dumps(historical)
            self.assertNotIn("DO_NOT_EXPORT", exported)
            self.assertNotIn(str(root), exported)
            output = root / "output"
            importer.save_historico(historical, manifest, output)
            self.assertEqual(stat.S_IMODE(output.stat().st_mode), 0o700)
            for filename in ("historico.json", "manifest.json"):
                self.assertEqual(stat.S_IMODE((output / filename).stat().st_mode), 0o600)

    def test_output_rejects_public_source_and_symlink_escape(self):
        with tempfile.TemporaryDirectory(dir="/private/tmp") as tmp:
            root = Path(tmp) / "project"
            root.mkdir()
            for target in (root / "src", root / "public"):
                with self.assertRaises(ValueError):
                    importer.validate_output_dir(target, root)
            outside = Path(tmp) / "outside"
            outside.mkdir()
            (root / ".local").symlink_to(outside, target_is_directory=True)
            with self.assertRaises(ValueError):
                importer.validate_output_dir(root / ".local/data", root)

    @staticmethod
    def write_csv(path, example, rows):
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("w", encoding="utf-8-sig", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=list(example))
            writer.writeheader()
            writer.writerows(rows)


if __name__ == "__main__":
    unittest.main()

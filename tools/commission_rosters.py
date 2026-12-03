"""Actualiza la composición publicada para las comisiones del calendario."""

import gzip
import json
import xml.etree.ElementTree as ET
from datetime import datetime
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

DATA = Path(__file__).resolve().parents[1] / "site" / "data"
SOURCE = "https://parlamentaria.legislatura.gob.ar"
ENDPOINT = f"{SOURCE}/webservices/Json.asmx/GetComisionIntegrantesyCargos"


def roster(commission_id):
    request = Request(ENDPOINT, urlencode({"idComision": commission_id}).encode())
    with urlopen(request, timeout=20) as response:
        root = ET.fromstring(response.read())

    members = []
    for row in root.findall("{*}comisioncargos"):
        fields = {child.tag.split("}")[-1]: (child.text or "").strip() for child in row}
        if fields["id_comision"] != commission_id:
            raise ValueError(f"Identificador inesperado para la comisión {commission_id}")
        members.append({
            "id": fields["id_legislador"],
            "nombre": f'{fields["nombre_legislador"]} {fields["apellido_legislador"]}',
            "cargo": fields["nombre_cargo"] or "Vocal",
            "bloque": fields.get("bloque", ""),
            "desde": fields["fch_desde"].split()[0],
        })
    return {
        "fuente": f"{SOURCE}/pages/comisiones_composicion.aspx?idCom={commission_id}",
        "integrantes": members,
    }


def main():
    with gzip.open(DATA / "comisiones.json.gz", "rt", encoding="utf-8") as source:
        meetings = json.load(source)["reuniones"]
    ids = sorted({row["comision_id"] for row in meetings if row["comision_id"]})
    commissions = {commission_id: roster(commission_id) for commission_id in ids}
    snapshot = {"captura": datetime.now(ZoneInfo("America/Argentina/Buenos_Aires")).date().isoformat(),
                "comisiones": commissions}
    (DATA / "composicion-comisiones.json").write_text(
        json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()

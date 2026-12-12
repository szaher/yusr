import json, sys
from decimal import Decimal
from pathlib import Path

required = set("build dependencies privacy access records curriculum journeys operations".split())
optional = set("assessment payments ai".split())

def check(data):
    errors = []
    def valid(x):
        return isinstance(x,str) and x.strip().lower() not in ("","todo","unknown","tbd","-","n/a")
    if not valid(data["release"]):
        errors.append("missing release")
    gates = data["gates"]
    if set(gates) != required | optional:
        raise ValueError("gate list mismatch")
    for name, row in gates.items():
        if not isinstance(row,list):
            raise ValueError("invalid gate")
        status, proof = row
        if not valid(proof) or not (status == "PASS" or (name in optional and status == "NA")):
            errors.append(name)
    if not all(isinstance(data[k],list) for k in ("scores","findings")):
        raise ValueError("expected lists")
    for i, f in enumerate(data["findings"]):
        if not valid(f["id"]) or f["priority"] not in ("P2","P3"):
            errors.append("finding %d" % i)
    if data["scores"] and gates["assessment"][0] == "NA":
        errors.append("assessment scope")
    for i,row in enumerate(data["scores"]):
        a,b,t,result = row
        if not all(type(v) in (int,Decimal) and Decimal(v).is_finite() for v in (a,b,t)):
            raise ValueError("invalid score")
        from fractions import Fraction
        if not (0 <= a <= b and b > 0 and 0 <= t <= 100) or result is not (Fraction(a)*100 >= Fraction(b)*Fraction(t)):
            errors.append("score %d" % i)
    return errors

if __name__ == "__main__":
    try:
        problems = check(json.loads(Path(sys.argv[1]).read_text(),parse_float=Decimal))
    except (ValueError,TypeError,KeyError,IndexError,OSError,ArithmeticError):
        print("NO-GO invalid or missing release data")
        sys.exit(2)
    print("NO-GO " + ", ".join(problems) if problems else "Eligible for human review")
    sys.exit(int(bool(problems)))

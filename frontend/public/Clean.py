import csv

input_file = "fixed_icdx.csv"
output_file = "ICDX_cleaned.csv"

with open(input_file, "r", encoding="utf-8") as infile, \
     open(output_file, "w", encoding="utf-8", newline="") as outfile:
    
    reader = csv.DictReader(infile)
    fieldnames = ["Icdx", "Ename", "Cname", "Alias"]
    writer = csv.DictWriter(outfile, fieldnames=fieldnames)
    writer.writeheader()

    for row in reader:
        writer.writerow({
            "Icdx": row.get("Icd", ""),
            "Ename": row.get("Ename", ""),
            "Cname": row.get("Cname", ""),
            "Alias": ""  # 預留空白
        })


# CLI Usage Guide — AJK CodeDoctor AI

## Scan a Local Project
```bash
php cli.php scan /path/to/project --mode=full
```

## Export JSON, HTML, or CSV Report
```bash
php cli.php scan /path/to/project --mode=security --format=json --out=security-report.json
php cli.php scan /path/to/project --mode=deployment --format=html --out=deployment.html
php cli.php scan /path/to/project --mode=laravel --format=csv --out=laravel.csv
```

## Manage Scan History
```bash
php cli.php history
php cli.php clear-history
```

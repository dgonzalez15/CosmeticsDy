{ pkgs ? import <nixpkgs> {} }:

pkgs.mkShell {
  buildInputs = with pkgs; [
    nodejs_20
    python311
    python311Packages.fastapi
    python311Packages.uvicorn
    python311Packages.pandas
    python311Packages.openpyxl
    python311Packages.python-multipart
  ];
}

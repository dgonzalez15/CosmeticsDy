"""
Backend API para gestión de inventario multi-hoja de Excel
Maneja PAQUETES, PEDIDO, VENTA, BASE
"""
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from typing import Dict, List, Any
import pandas as pd
import io
from datetime import datetime

app = FastAPI(title="Beauty Cosmetics Inventory API", version="1.0.0")

# Configurar CORS - Permitir múltiples puertos para desarrollo y producción
import os

allowed_origins = [
    "http://localhost:3000",
    "http://localhost:3007",
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3007",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
]

# Agregar dominio de producción de Vercel si existe
frontend_url = os.getenv("FRONTEND_URL")
if frontend_url:
    allowed_origins.append(frontend_url)
    # También permitir subdominios de vercel
    allowed_origins.append("https://*.vercel.app")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins if not frontend_url else ["*"],  # En producción permitir todos si está configurado
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Almacenamiento en memoria de todas las hojas del Excel
excel_sheets: Dict[str, pd.DataFrame] = {}


def clean_value(value):
    """Limpiar valores eliminando símbolos de moneda y espacios"""
    if pd.isna(value):
        return ""
    if isinstance(value, (int, float)):
        return value
    value_str = str(value).strip()
    return value_str


def dataframe_to_dict(df: pd.DataFrame, sheet_name: str) -> List[Dict]:
    """Convertir DataFrame a lista de diccionarios con limpieza de datos"""
    records = []
    for idx, row in df.iterrows():
        record = {"id": int(idx) + 1, "sheet": sheet_name}
        for col in df.columns:
            value = row[col]
            # Limpiar y convertir valor a tipos Python nativos
            if pd.isna(value):
                record[col] = ""
            elif hasattr(value, 'item'):  # numpy types (int64, float64, etc.)
                record[col] = value.item()
            elif isinstance(value, (int, float)):
                record[col] = value
            else:
                record[col] = str(value).strip()
        records.append(record)
    return records


@app.get("/")
async def root():
    return {
        "message": "Beauty Cosmetics Inventory API",
        "version": "1.0.0",
        "sheets": list(excel_sheets.keys()) if excel_sheets else []
    }


@app.get("/api/ping")
async def ping():
    return {"ok": True}


@app.post("/upload")
async def upload_file(file: UploadFile = File(...)):
    """Subir archivo Excel con múltiples hojas"""
    global excel_sheets
    
    if not file.filename.endswith(('.xlsx', '.xls')):
        raise HTTPException(status_code=400, detail="Solo se permiten archivos Excel (.xlsx, .xls)")
    
    try:
        contents = await file.read()
        
        # Leer todas las hojas del Excel
        excel_file = pd.ExcelFile(io.BytesIO(contents))
        excel_sheets = {}
        
        all_data = {}
        
        for sheet_name in excel_file.sheet_names:
            # Intentar detectar la fila de encabezados
            # Leer primero sin header para buscar
            df_temp = pd.read_excel(excel_file, sheet_name=sheet_name, header=None, nrows=10)
            
            header_row = 0
            # Buscar fila con headers (tiene texto no vacío en varias columnas)
            for i in range(min(10, len(df_temp))):
                row = df_temp.iloc[i]
                non_null = row.dropna().tolist()
                # Si hay al menos 3 valores no vacíos que parecen headers
                if len(non_null) >= 3:
                    # Verificar que sean strings (no números)
                    if all(isinstance(v, str) for v in non_null[:3]):
                        header_row = i
                        break
            
            # Leer con el header correcto
            df = pd.read_excel(excel_file, sheet_name=sheet_name, header=header_row)
            
            # Eliminar columnas completamente vacías o "Unnamed"
            df = df.loc[:, ~df.columns.str.contains('^Unnamed')]
            
            # NO eliminar filas vacías - mantener la estructura de la hoja
            # Solo resetear el índice
            df = df.reset_index(drop=True)
            excel_sheets[sheet_name] = df
            
            # Convertir a formato JSON
            all_data[sheet_name] = {
                "columns": df.columns.tolist(),
                "data": dataframe_to_dict(df, sheet_name),
                "total": len(df)
            }
        
        return {
            "message": "Archivo cargado exitosamente",
            "filename": file.filename,
            "sheets": all_data
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error al procesar el archivo: {str(e)}")


@app.get("/sheets")
async def get_all_sheets():
    """Obtener todas las hojas con sus datos"""
    if not excel_sheets:
        return {}
    
    all_data = {}
    for sheet_name, df in excel_sheets.items():
        # Limpiar columnas Unnamed antes de enviar
        clean_df = df.loc[:, ~df.columns.str.contains('^Unnamed')]
        all_data[sheet_name] = {
            "columns": clean_df.columns.tolist(),
            "data": dataframe_to_dict(clean_df, sheet_name),
            "total": len(clean_df)
        }
    
    return all_data


@app.get("/sheets/{sheet_name}")
async def get_sheet(sheet_name: str):
    """Obtener datos de una hoja específica"""
    if sheet_name not in excel_sheets:
        raise HTTPException(status_code=404, detail=f"Hoja '{sheet_name}' no encontrada")
    
    df = excel_sheets[sheet_name]
    return {
        "sheet": sheet_name,
        "columns": df.columns.tolist(),
        "data": dataframe_to_dict(df, sheet_name),
        "total": len(df)
    }


@app.put("/sheets/{sheet_name}/row/{row_id}")
async def update_row(sheet_name: str, row_id: int, row_data: Dict[str, Any]):
    """Actualizar una fila en una hoja específica"""
    global excel_sheets
    
    if sheet_name not in excel_sheets:
        raise HTTPException(status_code=404, detail=f"Hoja '{sheet_name}' no encontrada")
    
    df = excel_sheets[sheet_name]
    idx = row_id - 1
    
    if idx < 0 or idx >= len(df):
        raise HTTPException(status_code=404, detail="Fila no encontrada")
    
    try:
        # Actualizar solo los campos proporcionados
        for col, value in row_data.items():
            if col in df.columns and col != 'id' and col != 'sheet':
                df.at[idx, col] = value
        
        # LÓGICA ESPECIAL PARA BASE: Si se modificó SALIDAS, actualizar STOCK y crear registro en VENTA
        if sheet_name == 'BASE' and 'SALIDAS' in row_data and 'VENTA' in excel_sheets:
            # Obtener SALIDAS nueva ingresada por el usuario
            try:
                salidas_nueva = float(row_data['SALIDAS']) if str(row_data['SALIDAS']).strip() != '' else 0
                
                # 1. Actualizar STOCK: restar la cantidad de SALIDAS del STOCK actual
                if 'STOCK' in df.columns and salidas_nueva > 0:
                    stock_actual = df.at[idx, 'STOCK']
                    
                    # Convertir a número, manejar valores vacíos
                    stock_num = float(stock_actual) if not pd.isna(stock_actual) and str(stock_actual).strip() != '' else 0
                    
                    # STOCK = STOCK_ACTUAL - SALIDAS_NUEVA
                    nuevo_stock = stock_num - salidas_nueva
                    df.at[idx, 'STOCK'] = max(0, nuevo_stock)  # No permitir stock negativo
            
                # 2. Si SALIDAS > 0, agregar registro en VENTA
                if salidas_nueva > 0:
                    venta_df = excel_sheets['VENTA']
                    
                    # Crear registro en VENTA con datos de BASE
                    nueva_venta = {}
                    for col in venta_df.columns:
                        if col == 'MARCA' and 'MARCA' in df.columns:
                            nueva_venta[col] = df.at[idx, 'MARCA']
                        elif col == 'NOMBRE' and 'NOMBRE' in df.columns:
                            nueva_venta[col] = df.at[idx, 'NOMBRE']
                        elif col == 'TAMAÑO' and 'TAMAÑO' in df.columns:
                            nueva_venta[col] = df.at[idx, 'TAMAÑO']
                        elif col == 'CANTIDAD':
                            nueva_venta[col] = salidas_nueva
                        elif col == 'VALOR' and 'PRECIO PÚBLICO' in df.columns:
                            precio = df.at[idx, 'PRECIO PÚBLICO']
                            try:
                                precio_num = float(precio) if not pd.isna(precio) and str(precio).strip() != '' else 0
                                nueva_venta[col] = precio_num * salidas_nueva
                            except (ValueError, TypeError):
                                nueva_venta[col] = 0
                        elif col == 'ESTADO':
                            nueva_venta[col] = 'Vendido'
                        elif col == 'CLIENTES':
                            nueva_venta[col] = ''
                        else:
                            nueva_venta[col] = ''
                    
                    # Agregar a VENTA
                    new_venta_df = pd.DataFrame([nueva_venta])
                    excel_sheets['VENTA'] = pd.concat([venta_df, new_venta_df], ignore_index=True)
                    
            except (ValueError, TypeError, KeyError):
                pass  # Si hay error, continuar sin agregar a VENTA
        
        # Devolver fila actualizada con conversión de tipos numpy a Python nativos
        updated_row = {"id": row_id, "sheet": sheet_name}
        for col in df.columns:
            val = df.at[idx, col]
            # Convertir tipos numpy a Python nativos
            if pd.isna(val):
                updated_row[col] = None
            elif hasattr(val, 'item'):  # numpy types
                updated_row[col] = val.item()
            else:
                updated_row[col] = val
        
        return updated_row
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error al actualizar: {str(e)}")


@app.post("/sheets/{sheet_name}/row")
async def add_row(sheet_name: str, row_data: Dict[str, Any]):
    """Agregar una nueva fila a una hoja específica"""
    global excel_sheets
    
    if sheet_name not in excel_sheets:
        raise HTTPException(status_code=404, detail=f"Hoja '{sheet_name}' no encontrada")
    
    df = excel_sheets[sheet_name]
    
    try:
        # Crear nueva fila
        new_row = {}
        for col in df.columns:
            new_row[col] = row_data.get(col, "")
        
        # Agregar al DataFrame
        new_df = pd.DataFrame([new_row])
        excel_sheets[sheet_name] = pd.concat([df, new_df], ignore_index=True)
        
        new_id = len(excel_sheets[sheet_name])
        
        return {
            "id": new_id,
            "sheet": sheet_name,
            **new_row
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error al agregar fila: {str(e)}")


@app.delete("/sheets/{sheet_name}/row/{row_id}")
async def delete_row(sheet_name: str, row_id: int):
    """Eliminar una fila de una hoja específica"""
    global excel_sheets
    
    if sheet_name not in excel_sheets:
        raise HTTPException(status_code=404, detail=f"Hoja '{sheet_name}' no encontrada")
    
    df = excel_sheets[sheet_name]
    idx = row_id - 1
    
    if idx < 0 or idx >= len(df):
        raise HTTPException(status_code=404, detail="Fila no encontrada")
    
    try:
        excel_sheets[sheet_name] = df.drop(idx).reset_index(drop=True)
        return {"message": "Fila eliminada exitosamente"}
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error al eliminar: {str(e)}")


@app.get("/export")
async def export_excel():
    """Exportar todas las hojas a un archivo Excel"""
    if not excel_sheets:
        raise HTTPException(status_code=404, detail="No hay datos para exportar")
    
    try:
        output = io.BytesIO()
        
        with pd.ExcelWriter(output, engine='openpyxl') as writer:
            for sheet_name, df in excel_sheets.items():
                df.to_excel(writer, sheet_name=sheet_name, index=False)
                
                # Ajustar ancho de columnas
                worksheet = writer.sheets[sheet_name]
                for column in worksheet.columns:
                    max_length = 0
                    column_letter = column[0].column_letter
                    for cell in column:
                        try:
                            if len(str(cell.value)) > max_length:
                                max_length = len(str(cell.value))
                        except:
                            pass
                    adjusted_width = min(max_length + 2, 50)
                    worksheet.column_dimensions[column_letter].width = adjusted_width
        
        output.seek(0)
        
        filename = f"BeautyCosmetics_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
        
        return StreamingResponse(
            output,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f"attachment; filename={filename}"}
        )
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error al exportar: {str(e)}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

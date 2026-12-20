import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { CircleAlert, CloudUpload, FileSpreadsheet } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { ErrorHelp } from '../errors'

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString('es-GT', { maximumFractionDigits: 1 })} KB`
  return `${(bytes / 1024 / 1024).toLocaleString('es-GT', { maximumFractionDigits: 1 })} MB`
}

function validate(files: File[]): ErrorHelp | null {
  if (files.length > 1)
    return {
      title: 'Soltaste más de un archivo',
      solution: 'Sube un archivo a la vez. Elige uno ahora y repite con el otro después.',
    }
  const f = files[0]
  if (!f) return null
  const name = f.name.toLowerCase()
  if (name.endsWith('.xls'))
    return {
      title: 'No leemos archivos .xls',
      solution: 'Ábrelo en Excel, guárdalo como .xlsx (Archivo > Guardar como) y súbelo de nuevo.',
    }
  if (!name.endsWith('.csv') && !name.endsWith('.xlsx'))
    return {
      title: 'Este tipo de archivo no sirve',
      solution: 'Sube un archivo .csv o .xlsx. Si es otro formato, guárdalo como .xlsx desde Excel.',
    }
  if (f.size === 0)
    return {
      title: 'El archivo está vacío',
      solution: 'Descárgalo otra vez desde tu banco o sistema de ventas y comprueba que tenga movimientos.',
    }
  return null
}

interface Props {
  file: File | null
  disabled?: boolean
  /** Motivo visible cuando la zona está deshabilitada. */
  disabledHint?: string
  onSelect: (file: File) => void
}

export function FileDropzone({ file, disabled = false, disabledHint, onSelect }: Props) {
  const uid = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const depth = useRef(0)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<ErrorHelp | null>(null)

  // Soltar un archivo fuera de la zona no debe hacer que el navegador lo abra.
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault()
    window.addEventListener('dragover', stop)
    window.addEventListener('drop', stop)
    return () => {
      window.removeEventListener('dragover', stop)
      window.removeEventListener('drop', stop)
    }
  }, [])

  const handle = (files: File[]) => {
    if (files.length === 0) return
    const problem = validate(files)
    setError(problem)
    if (!problem && files[0]) onSelect(files[0])
  }

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    // Vaciar el valor permite volver a elegir el mismo archivo.
    e.target.value = ''
    handle(files)
  }

  const onDragEnter = (e: DragEvent) => {
    e.preventDefault()
    depth.current += 1
    if (!disabled) setDragging(true)
  }
  const onDragLeave = () => {
    depth.current = Math.max(0, depth.current - 1)
    if (depth.current === 0) setDragging(false)
  }
  const onDragOver = (e: DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    depth.current = 0
    setDragging(false)
    if (!disabled) handle(Array.from(e.dataTransfer.files))
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        data-testid="dropzone"
        data-dragging={dragging || undefined}
        onDragEnter={onDragEnter}
        onDragLeave={onDragLeave}
        onDragOver={onDragOver}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-4 text-center transition-colors duration-150 md:p-6',
          disabled ? 'border-border bg-muted text-muted-foreground' : 'border-input bg-card',
          dragging && 'border-primary bg-accent text-accent-foreground',
        )}
      >
        <label htmlFor={`${uid}-file`} className="sr-only">
          Archivo (.csv o .xlsx)
        </label>
        <input
          ref={inputRef}
          id={`${uid}-file`}
          type="file"
          accept=".csv,.xlsx"
          tabIndex={-1}
          disabled={disabled}
          onChange={onChange}
          aria-describedby={`${uid}-hint`}
          className="sr-only"
        />
        {file ? (
          <>
            <FileSpreadsheet aria-hidden="true" className="size-8 text-primary" />
            <p className="max-w-full font-medium break-all">{file.name}</p>
            <p className="text-sm text-muted-foreground">{formatFileSize(file.size)}</p>
          </>
        ) : (
          <>
            <CloudUpload aria-hidden="true" className="size-8" />
            <p className="font-medium">Arrastra tu archivo aquí</p>
            <p className="text-sm">o elige uno de tu equipo</p>
          </>
        )}
        <Button type="button" variant="outline" disabled={disabled} onClick={() => inputRef.current?.click()}>
          {file ? 'Cambiar archivo' : 'Elegir archivo'}
        </Button>
        <p id={`${uid}-hint`} className="text-sm">
          {disabled && disabledHint ? disabledHint : 'Formatos: .csv o .xlsx'}
        </p>
      </div>
      {error && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>{error.title}</AlertTitle>
          <AlertDescription>{error.solution}</AlertDescription>
        </Alert>
      )}
    </div>
  )
}

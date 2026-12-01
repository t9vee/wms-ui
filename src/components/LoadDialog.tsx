import { useState, type FormEvent } from 'react'
import { api, ApiError } from '../lib/api'
import type { Cell, LoadInput, OperationResult } from '../lib/types'
import { Button, ErrorBanner, Field, inputClass, Modal } from './ui'

const PALLET_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/
const BARCODE_RE = /^[A-Za-z0-9._-]{1,64}$/
const MAX_QUANTITY = 100_000

type Errors = Partial<Record<keyof LoadInput, string>>

interface FormState {
  pallet_number: string
  barcode: string
  item_name: string
  quantity: string
  location: string
}

function validate(form: FormState): Errors {
  const errors: Errors = {}
  const pallet = form.pallet_number.trim()
  const barcode = form.barcode.trim()
  const item = form.item_name.trim()
  const qty = form.quantity.trim()

  if (!pallet) errors.pallet_number = 'Pallet number is required.'
  else if (!PALLET_RE.test(pallet))
    errors.pallet_number = "Use letters, digits, '-' or '_' (max 32 characters)."

  if (!barcode) errors.barcode = 'Barcode is required.'
  else if (!BARCODE_RE.test(barcode))
    errors.barcode = "Use letters, digits, '.', '-' or '_' only (no spaces, max 64)."

  if (!item) errors.item_name = 'Item / product name is required.'
  else if (item.length > 120) errors.item_name = 'Keep the name under 120 characters.'

  if (!qty) errors.quantity = 'Quantity is required.'
  else if (!/^\d+$/.test(qty) || Number(qty) < 1 || Number(qty) > MAX_QUANTITY)
    errors.quantity = `Enter a whole number from 1 to ${MAX_QUANTITY.toLocaleString()}.`

  if (!form.location) errors.location = 'Choose a destination location.'
  return errors
}

export default function LoadDialog({
  open,
  cells,
  initialLocation,
  onClose,
  onLoaded,
  onStale,
}: {
  open: boolean
  cells: Cell[]
  initialLocation: string
  onClose: () => void
  onLoaded: (result: OperationResult) => void
  /** Called on a 409 so the caller can refresh the map with the latest state. */
  onStale: () => void
}) {
  const [form, setForm] = useState<FormState>({
    pallet_number: '',
    barcode: '',
    item_name: '',
    quantity: '',
    location: initialLocation,
  })
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const storage = cells.filter((c) => !c.is_transfer_point)
  const set = (key: keyof FormState) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setServerError(null)
    const found = validate(form)
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSubmitting(true)
    try {
      const result = await api.load({
        pallet_number: form.pallet_number.trim(),
        barcode: form.barcode.trim(),
        item_name: form.item_name.trim(),
        quantity: Number(form.quantity),
        location: form.location,
      })
      onLoaded(result)
    } catch (e) {
      const err = e as ApiError
      const fieldErrors: Errors = {}
      for (const [key, messages] of Object.entries(err.fields)) {
        if (messages[0]) fieldErrors[key as keyof LoadInput] = messages[0]
      }
      setErrors(fieldErrors)
      setServerError(err.message)
      if (err.status === 409) onStale()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Load pallet" testId="load-dialog">
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-sm text-slate-600">
          Palletise at A1, then the shuttle transfers the pallet to the destination you choose.
        </p>
        {serverError && <ErrorBanner>{serverError}</ErrorBanner>}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pallet number" htmlFor="pallet_number" error={errors.pallet_number}>
            <input
              id="pallet_number"
              name="pallet_number"
              autoFocus
              autoComplete="off"
              value={form.pallet_number}
              onChange={(e) => set('pallet_number')(e.target.value)}
              aria-invalid={!!errors.pallet_number}
              aria-describedby={errors.pallet_number ? 'pallet_number-error' : undefined}
              className={inputClass(!!errors.pallet_number)}
            />
          </Field>
          <Field label="Barcode" htmlFor="barcode" error={errors.barcode}>
            <input
              id="barcode"
              name="barcode"
              autoComplete="off"
              inputMode="text"
              value={form.barcode}
              onChange={(e) => set('barcode')(e.target.value)}
              aria-invalid={!!errors.barcode}
              aria-describedby={errors.barcode ? 'barcode-error' : undefined}
              className={inputClass(!!errors.barcode)}
            />
          </Field>
        </div>

        <Field label="Item / product name" htmlFor="item_name" error={errors.item_name}>
          <input
            id="item_name"
            name="item_name"
            autoComplete="off"
            value={form.item_name}
            onChange={(e) => set('item_name')(e.target.value)}
            aria-invalid={!!errors.item_name}
            aria-describedby={errors.item_name ? 'item_name-error' : undefined}
            className={inputClass(!!errors.item_name)}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Quantity" htmlFor="quantity" error={errors.quantity}>
            <input
              id="quantity"
              name="quantity"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_QUANTITY}
              step={1}
              value={form.quantity}
              onChange={(e) => set('quantity')(e.target.value)}
              aria-invalid={!!errors.quantity}
              aria-describedby={errors.quantity ? 'quantity-error' : undefined}
              className={inputClass(!!errors.quantity)}
            />
          </Field>
          <Field label="Destination location" htmlFor="location" error={errors.location}>
            <select
              id="location"
              name="location"
              value={form.location}
              onChange={(e) => set('location')(e.target.value)}
              aria-invalid={!!errors.location}
              aria-describedby={errors.location ? 'location-error' : undefined}
              className={inputClass(!!errors.location)}
            >
              <option value="">Select a location…</option>
              {storage.map((c) => (
                <option key={c.code} value={c.code} disabled={c.status === 'occupied'}>
                  {c.code}
                  {c.status === 'occupied' ? ' (occupied)' : ''}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Loading…' : 'Load pallet'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

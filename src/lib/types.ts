export type Role = 'admin' | 'auditor' | 'technician'

export interface User {
  id: number
  username: string
  role: Role
  is_active: boolean
  last_login: string | null
  date_joined: string
}

export interface Pallet {
  id: number
  pallet_number: string
  barcode: string
  item_name: string
  quantity: number
  location: string
  status: 'stored' | 'unloaded'
  loaded_at: string
  loaded_by_name: string
  unloaded_at: string | null
  unloaded_by_name: string
}

export type CellStatus = 'free' | 'occupied' | 'transfer'

export interface Cell {
  code: string
  column: string
  row: number
  is_transfer_point: boolean
  status: CellStatus
  pallet: Pallet | null
}

export interface Summary {
  occupied: number
  free: number
  capacity: number
}

export interface Warehouse {
  locations: Cell[]
  summary: Summary
  server_time: string
}

export interface OperationResult {
  message: string
  pallet: Pallet
  warehouse: Warehouse
}

export interface Shuttle {
  identifier: string
  status: string
  status_label: string
  battery_percent: number
  updated_at: string
}

export interface HistoryPoint {
  date: string
  occupied: number
  free: number
  is_today: boolean
}

export interface ActivityEvent {
  type: 'load' | 'unload'
  at: string
  pallet_number: string
  location: string
  item_name: string
  quantity: number
  by: string
}

export interface Dashboard {
  summary: Summary & {
    utilisation_percent: number
    total_units: number
    loaded_today: number
    unloaded_today: number
    oldest_pallet: Pallet | null
  }
  history: HistoryPoint[]
  history_definition: string
  pallets: Pallet[]
  recent_activity: ActivityEvent[]
  server_time: string
}

export interface LoginResponse {
  token: string
  expires_at: string
  user: User
}

export interface LoadInput {
  pallet_number: string
  barcode: string
  item_name: string
  quantity: number
  location: string
}

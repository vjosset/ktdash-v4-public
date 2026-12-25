'use client'

import { Button, Checkbox, Modal } from '@/components/ui'
import clsx from 'clsx'
import { useState } from 'react'

export type PrintOptions = {
  operatives: boolean
  // Only operatives selected for the game (deployed), not those in reserve
  operativesSelectedOnly: boolean
  ploys: boolean
  equipment: boolean
  equipmentSelectedOnly: boolean
  equipmentFaction: boolean
  equipmentUniversal: boolean
  ops: boolean
  opsSelectedOnly: boolean
}

// Defaults match what roster printing produced before these options existed
export const DEFAULT_PRINT_OPTIONS: PrintOptions = {
  operatives: true,
  operativesSelectedOnly: true,
  ploys: true,
  equipment: true,
  equipmentSelectedOnly: false,
  equipmentFaction: true,
  equipmentUniversal: false,
  ops: true,
  opsSelectedOnly: false,
}

const PRINT_OPTIONS_STORAGE_KEY = 'ktdash.printOptions'

// Remember the last choices so repeat prints are one click
export function loadPrintOptions(): PrintOptions {
  try {
    const saved = JSON.parse(localStorage.getItem(PRINT_OPTIONS_STORAGE_KEY) || '{}')
    return { ...DEFAULT_PRINT_OPTIONS, ...saved }
  } catch {
    return DEFAULT_PRINT_OPTIONS
  }
}

function savePrintOptions(options: PrintOptions) {
  try {
    localStorage.setItem(PRINT_OPTIONS_STORAGE_KEY, JSON.stringify(options))
  } catch {
    // Storage unavailable (private mode, blocked site data) - options just won't be remembered
  }
}

type PrintOptionsModalProps = {
  initialOptions: PrintOptions
  totalOperativeCount: number
  selectedOperativeCount: number
  selectedEquipmentCount: number
  selectedOpsCount: number
  // Selected ops live in this browser's storage, so they only mean something to the roster owner
  canPrintSelectedOps: boolean
  onPrint: (options: PrintOptions) => void
  onClose: () => void
}

export default function PrintOptionsModal({
  initialOptions,
  totalOperativeCount,
  selectedOperativeCount,
  selectedEquipmentCount,
  selectedOpsCount,
  canPrintSelectedOps,
  onPrint,
  onClose,
}: PrintOptionsModalProps) {
  const [options, setOptions] = useState<PrintOptions>({
    ...initialOptions,
    opsSelectedOnly: canPrintSelectedOps && initialOptions.opsSelectedOnly,
  })

  const set = (key: keyof PrintOptions, value: boolean) => setOptions(prev => ({ ...prev, [key]: value }))

  const nothingToPrint = !options.operatives && !options.ploys && !options.equipment && !options.ops
  // "All equipment" with neither source ticked would print no equipment
  const noEquipmentSource = options.equipment && !options.equipmentSelectedOnly
    && !options.equipmentFaction && !options.equipmentUniversal

  const handlePrint = () => {
    savePrintOptions(options)
    onPrint(options)
  }

  return (
    <Modal
      title="Print Roster"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            <h6>Cancel</h6>
          </Button>
          <Button onClick={handlePrint} disabled={nothingToPrint || noEquipmentSource}>
            <h6>Print</h6>
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Choose what to include in the printout.</p>

        <div>
          <OptionRow id="print_operatives" label="Operative cards" checked={options.operatives} onChange={(v) => set('operatives', v)} />
          <div className="ml-6 mt-1 space-y-1">
            <RadioRow
              id="print_ops_deployed"
              name="print_operatives_scope"
              label={`Selected for the game only (${selectedOperativeCount} deployed)`}
              checked={options.operativesSelectedOnly}
              disabled={!options.operatives}
              onChange={() => set('operativesSelectedOnly', true)}
            />
            <RadioRow
              id="print_ops_everyone"
              name="print_operatives_scope"
              label={`All operatives, including reserves (${totalOperativeCount})`}
              checked={!options.operativesSelectedOnly}
              disabled={!options.operatives}
              onChange={() => set('operativesSelectedOnly', false)}
            />
          </div>
        </div>

        <OptionRow id="print_ploys" label="Ploys" checked={options.ploys} onChange={(v) => set('ploys', v)} />

        <div>
          <OptionRow id="print_equipment" label="Equipment" checked={options.equipment} onChange={(v) => set('equipment', v)} />
          <div className="ml-6 mt-1 space-y-1">
            <RadioRow
              id="print_eq_selected"
              name="print_equipment_scope"
              label={`Selected equipment only (${selectedEquipmentCount} selected)`}
              checked={options.equipmentSelectedOnly}
              disabled={!options.equipment}
              onChange={() => set('equipmentSelectedOnly', true)}
            />
            <RadioRow
              id="print_eq_all"
              name="print_equipment_scope"
              label="All equipment"
              checked={!options.equipmentSelectedOnly}
              disabled={!options.equipment}
              onChange={() => set('equipmentSelectedOnly', false)}
            />
            <div className="ml-6 space-y-1">
              <OptionRow
                id="print_eq_faction"
                label="Faction equipment"
                checked={options.equipmentFaction}
                disabled={!options.equipment || options.equipmentSelectedOnly}
                onChange={(v) => set('equipmentFaction', v)}
              />
              <OptionRow
                id="print_eq_universal"
                label="Universal equipment"
                checked={options.equipmentUniversal}
                disabled={!options.equipment || options.equipmentSelectedOnly}
                onChange={(v) => set('equipmentUniversal', v)}
              />
              {noEquipmentSource && (
                <p className="text-sm text-muted-foreground">Tick faction or universal equipment, or untick Equipment.</p>
              )}
            </div>
          </div>
        </div>

        <div>
          <OptionRow id="print_ops" label="Tac Ops" checked={options.ops} onChange={(v) => set('ops', v)} />
          {canPrintSelectedOps && (
            <div className="ml-6 mt-1 space-y-1">
              <RadioRow
                id="print_ops_all"
                name="print_ops_scope"
                label="All Tac Ops for this team"
                checked={!options.opsSelectedOnly}
                disabled={!options.ops}
                onChange={() => set('opsSelectedOnly', false)}
              />
              <RadioRow
                id="print_ops_selected"
                name="print_ops_scope"
                label={`Selected Crit/Tac Op only (${selectedOpsCount} selected on the Ops tab)`}
                checked={options.opsSelectedOnly}
                disabled={!options.ops}
                onChange={() => set('opsSelectedOnly', true)}
              />
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}

function OptionRow({ id, label, checked, disabled, onChange }: {
  id: string
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label htmlFor={id} className={clsx('flex items-center gap-2 select-none', disabled ? 'text-muted cursor-not-allowed' : 'cursor-pointer')}>
      <Checkbox id={id} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

function RadioRow({ id, name, label, checked, disabled, onChange }: {
  id: string
  name: string
  label: string
  checked: boolean
  disabled?: boolean
  onChange: () => void
}) {
  return (
    <label htmlFor={id} className={clsx('flex items-center gap-2 select-none', disabled ? 'text-muted cursor-not-allowed' : 'cursor-pointer')}>
      <input type="radio" id={id} name={name} className="accent-main" checked={checked} disabled={disabled} onChange={onChange} />
      {label}
    </label>
  )
}

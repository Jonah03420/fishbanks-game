import { useMemo, useState } from 'react'
import {
    useTable, tableFeatures, rowSortingFeature, columnVisibilityFeature,
    createSortedRowModel, sortFn_basic,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, Download } from 'lucide-react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import {
    DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel,
    DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import NoData from '../NoData'
import { fisheryColumns, fisheryRows, fisheryCsv, fisheryCsvFilename } from '../../lib/fisheryData'
import { signed } from '../../lib/format'

// Reports → Fishery Data: raw data per round as a TanStack data table.
// Sort per column (click the header), column visibility menu (on < 768 px
// only the key columns are shown at first), sticky "Round" column when
// scrolling sideways, no pagination (at most 20 rounds), CSV export.
// Rows and columns come from src/lib/fisheryData.js, which leaves out
// everything the team doesn't see ('Original (hidden stock)' mode: no stock,
// total catch or growth — only the round, the ship price and the own catch).
const features = tableFeatures({
    rowSortingFeature,
    columnVisibilityFeature,
    sortedRowModel: createSortedRowModel(),
    sortFns: { basic: sortFn_basic },
})

const fmt = v => (v == null ? '—' : v.toLocaleString())
const CELL = {
    stock: r => fmt(r.stock),
    totalCatch: r => (r.isStart ? '—' : <span className="text-red-200">{fmt(r.totalCatch)}</span>),
    growth: r => (r.isStart || r.growth == null ? '—'
        : <span className={r.growth >= 0 ? 'text-green-200' : 'text-red-200'}>{signed(r.growth)}</span>),
    shipPrice: r => (r.shipPrice == null ? '—' : `${r.shipPrice.toLocaleString()}\u00a0€`),
    ownCatch: r => fmt(r.ownCatch),
    ownPerShip: r => (r.ownPerShip == null ? '—' : r.ownPerShip.toFixed(2)),
    agreementKept: r => (r.agreementKept == null ? '—'
        : <span className={r.agreementKept === 'yes' ? 'text-green-200' : 'text-red-200'}>{r.agreementKept === 'yes' ? 'Kept' : 'Broken'}</span>),
}
// Round column: kept quiet (small, normal weight, narrow, no fill or divider
// line) so the data columns stand out; on phones it sticks when the table
// scrolls sideways, there with an opaque fill so the columns slide under it
const STICKY = 'max-sm:sticky max-sm:left-0 max-sm:z-10 max-sm:bg-blue-900 w-0'

function downloadCsv(text, filename) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 0)
}

export default function FisheryDataTable({ gameState, activeSlot, roomCode, hidden }) {
    const narrow = useMediaQuery('(max-width: 767px)', false)
    const cols = fisheryColumns(gameState, activeSlot)
    const colKey = cols.map(c => c.id).join(',')
    // stable inputs for the table (columns change only with the information mode)
    const columns = useMemo(() => cols.map(c => ({
        id: c.id,
        accessorFn: r => r[c.id],
        header: c.label,
        meta: { key: c.key },
        sortFn: 'basic',
        sortUndefined: 'last',
        enableHiding: c.id !== 'runde',
        cell: ({ row }) => (c.id === 'runde' ? (row.original.isStart ? 'Start' : row.original.runde) : CELL[c.id](row.original)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    })), [colKey])
    const data = useMemo(() => fisheryRows(gameState, activeSlot),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [gameState.verlauf, gameState.fischbestand, gameState.teams, activeSlot])
    // Phones: only the key columns at first (the menu shows the others)
    const [initialState] = useState(() => ({
        columnVisibility: narrow ? Object.fromEntries(cols.filter(c => !c.key).map(c => [c.id, false])) : {},
    }))
    const table = useTable({ features, columns, data, initialState })

    const rows = table.getRowModel().rows
    const hideable = table.getAllLeafColumns().filter(c => c.getCanHide())

    return (
        <div className="bg-white/10 rounded-xl p-3" data-slot="fishery-data-table">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h3 className="font-bold text-sm">Fishery Data</h3>
                {data.length > 0 && (
                    <div className="flex gap-1.5">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="sm" className="max-sm:min-h-11 border-white/20 bg-white/5! hover:bg-white/15! text-blue-100 hover:text-white">
                                    <Columns3 aria-hidden="true" />Columns
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48 border border-white/15">
                                <DropdownMenuLabel className="text-blue-200">Show columns</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                {hideable.map(column => (
                                    <DropdownMenuCheckboxItem
                                        key={column.id}
                                        checked={column.getIsVisible()}
                                        onCheckedChange={v => column.toggleVisibility(!!v)}
                                        onSelect={e => e.preventDefault()}
                                        className="max-sm:min-h-11"
                                    >
                                        {column.columnDef.header}
                                    </DropdownMenuCheckboxItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <Button
                            variant="outline" size="sm"
                            onClick={() => downloadCsv(fisheryCsv(gameState, activeSlot), fisheryCsvFilename(roomCode, gameState))}
                            className="max-sm:min-h-11 border-white/20 bg-white/5! hover:bg-white/15! text-blue-100 hover:text-white"
                        >
                            <Download aria-hidden="true" />CSV
                        </Button>
                    </div>
                )}
            </div>
            {hidden && (
                <p className="text-sm text-blue-200 mb-2">Stock, total catch and growth: hidden until the end of the game. Your own catch per ship (chart below) is your signal.</p>
            )}
            {data.length === 0 ? (
                <NoData>No data yet – complete the first round.</NoData>
            ) : (
                <Table className="text-sm">
                    <TableHeader>
                        {table.getHeaderGroups().map(group => (
                            <TableRow key={group.id} className="border-white/10 hover:bg-transparent">
                                {group.headers.map(header => {
                                    const sorted = header.column.getIsSorted()
                                    const first = header.column.id === 'runde'
                                    const Icon = sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown
                                    return (
                                        <TableHead
                                            key={header.id}
                                            aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
                                            className={`h-auto p-0 text-blue-200 ${first ? `${STICKY} text-left text-xs` : 'text-right'}`}
                                        >
                                            <button
                                                type="button"
                                                onClick={header.column.getToggleSortingHandler()}
                                                className={`inline-flex w-full items-center gap-1 px-2 py-1.5 max-sm:min-h-11 ${first ? 'font-normal' : 'font-medium'} hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-300 rounded ${first ? 'justify-start' : 'justify-end'}`}
                                            >
                                                {header.column.columnDef.header}
                                                <Icon aria-hidden="true" className={`size-3 ${sorted ? 'text-white' : 'opacity-60'}`} />
                                            </button>
                                        </TableHead>
                                    )
                                })}
                            </TableRow>
                        ))}
                    </TableHeader>
                    <TableBody>
                        {rows.map((row, i) => (
                            <TableRow key={row.id} className={`border-white/5 hover:bg-white/5 ${i % 2 !== 0 ? 'bg-white/5' : ''} ${row.original.isStart ? 'text-blue-200' : ''}`}>
                                {row.getVisibleCells().map(cell => (
                                    <TableCell
                                        key={cell.id}
                                        className={`px-2 py-1 tabular-nums ${cell.column.id === 'runde' ? `${STICKY} text-xs text-blue-200` : 'text-right'}`}
                                    >
                                        <table.FlexRender cell={cell} />
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </div>
    )
}

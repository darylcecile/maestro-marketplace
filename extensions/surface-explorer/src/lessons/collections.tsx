import { useState } from 'react'
import { Action, Empty, List, Section, Table, Tree, type ListItem, type TableRow, type TableSort } from '@maestro/extensions'

interface Report { id: string; name: string; pages: number }

const REPORTS: Report[] = [
  { id: 'q1', name: 'Q1 summary', pages: 12 },
  { id: 'audit', name: 'Security audit', pages: 48 },
  { id: 'roadmap', name: 'Roadmap', pages: 7 },
]

/** List, Table and Tree with controlled selection, sorting, expansion and row actions. */
export function CollectionsLesson() {
  return (
    <>
      <PinnedList />
      <ReportTable />
      <FileTree />
    </>
  )
}

function PinnedList() {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [pinned, setPinned] = useState<string[]>(['inbox'])
  const togglePin = (id: string) => setPinned(ids => ids.includes(id) ? ids.filter(other => other !== id) : [...ids, id])
  const folders = [
    { id: 'inbox', label: 'Inbox', description: '3 unread' },
    { id: 'drafts', label: 'Drafts', description: 'Empty' },
    { id: 'archive', label: 'Archive', description: 'Read-only', disabled: true },
  ]

  return (
    <Section title="List" description="Single selection. Each enabled row has a Pin action.">
      <List
        label="Folders"
        selection="single"
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        items={folders.map((folder): ListItem => ({
          ...folder,
          icon: 'folder',
          accessories: pinned.includes(folder.id) ? [{ type: 'status', label: 'Pinned', tone: 'accent' }] : [],
          actions: folder.disabled ? [] : [{ label: pinned.includes(folder.id) ? 'Unpin' : 'Pin', icon: 'pin', onAction: () => togglePin(folder.id) }],
        }))}
      />
    </Section>
  )
}

function ReportTable() {
  const [reports, setReports] = useState(REPORTS)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [sort, setSort] = useState<TableSort | null>({ columnId: 'name', direction: 'asc' })
  const remove = (id: string) => {
    setReports(rows => rows.filter(row => row.id !== id))
    setSelectedIds(ids => ids.filter(other => other !== id))
  }

  return (
    <Section
      title="Table"
      description={`Sort by a column header. ${selectedIds.length} of ${reports.length} selected.`}
    >
      <Table
        label="Reports"
        selection="multiple"
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        sort={sort}
        onSortChange={setSort}
        columns={[
          { id: 'name', label: 'Name', width: 'fill', sortable: true },
          { id: 'pages', label: 'Pages', width: 'small', align: 'end', sortable: true },
        ]}
        rows={sorted(reports, sort).map((report): TableRow => ({
          id: report.id,
          cells: {
            name: { type: 'text', text: report.name },
            pages: { type: 'text', text: String(report.pages), tone: 'muted' },
          },
          actions: [{ label: 'Remove', icon: 'trash', destructive: true, onAction: () => remove(report.id) }],
        }))}
        empty={<Empty title="No reports" icon="table" actions={<Action label="Restore" icon="refresh" onAction={() => setReports(REPORTS)} />} />}
      />
    </Section>
  )
}

/** The table shows rows in the order you pass them, so apply the sort to the data too. */
function sorted(reports: Report[], sort: TableSort | null) {
  if (!sort) return reports
  const key = sort.columnId as 'name' | 'pages'
  const order = sort.direction === 'asc' ? 1 : -1
  return [...reports].sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * order)
}

function FileTree() {
  const [expandedIds, setExpandedIds] = useState<string[]>(['src'])
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const expandAll = () => setExpandedIds(['src', 'lessons'])

  return (
    <Section
      title="Tree"
      description="Flat items linked by parentId, with controlled expansion."
      actions={<Action label="Collapse all" icon="minus" disabled={!expandedIds.length} onAction={() => setExpandedIds([])} />}
    >
      <Tree
        label="Files"
        selection="single"
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        expandedIds={expandedIds}
        onExpandedChange={setExpandedIds}
        items={[
          { id: 'src', label: 'src', icon: 'folder', actions: [{ label: 'Expand all', icon: 'chevron-down', onAction: expandAll }] },
          { id: 'provider', parentId: 'src', label: 'provider.ts', icon: 'code' },
          { id: 'lessons', parentId: 'src', label: 'lessons', icon: 'folder' },
          { id: 'layout', parentId: 'lessons', label: 'layout.tsx', icon: 'code' },
          { id: 'manifest', label: 'plugin.json', icon: 'file' },
        ]}
      />
    </Section>
  )
}

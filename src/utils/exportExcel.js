import { api } from '../services/api'
import { buildElectionResults } from './electionResults'

// Builds the Excel report from anonymous data only: totals per candidate pair and
// one row per ballot in random order, with no NIM, name or time.
export async function exportToExcel() {
    const [XLSX, data] = await Promise.all([import('xlsx'), api('/admin/export')])
    const results = buildElectionResults(data)
    const exportedAt = new Date().toLocaleString('en-GB')
    const workbook = XLSX.utils.book_new()

    const summary = [
        ['GIBEI VOTING RESULTS REPORT'],
        ['Exported', exportedAt],
        ['Registered voters', results.registered],
        ['Voters who voted', results.participated],
        ['Turnout', results.turnout === null ? '-' : `${results.turnout.toFixed(1)}%`],
        ['Ballots counted', results.ballots],
        [],
        ['Rank', 'No.', 'Candidate pair', 'Average score', 'Ratings received', 'Total points'],
        ...results.ranked.map((candidate, index) => [
            index + 1,
            candidate.number,
            candidate.name,
            candidate.average === null ? '-' : Number(candidate.average.toFixed(2)),
            candidate.ratingCount,
            candidate.total,
        ]),
    ]
    const summarySheet = XLSX.utils.aoa_to_sheet(summary)
    summarySheet['!cols'] = [{ wch: 18 }, { wch: 6 }, { wch: 34 }, { wch: 14 }, { wch: 16 }, { wch: 13 }]
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary')

    const pairs = [...results.candidatesById.values()]
    const distribution = [
        ['SCORE DISTRIBUTION (number of ratings at each score)'],
        ['Score', ...pairs.map(pair => `${pair.number} · ${pair.name}`), 'All pairs'],
        ...Array.from({ length: 10 }, (_, index) => [index + 1, ...pairs.map(pair => pair.distribution[index]), results.distribution[index]]),
    ]
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(distribution), 'Distribution')

    const ballots = [
        ['ANONYMOUS BALLOTS (random order, not linked to any voter)'],
        ['Ballot', ...pairs.map(pair => `${pair.number} · ${pair.name}`)],
        ...data.anonymousBallots.map((ballot, index) => [index + 1, ...pairs.map(pair => ballot.ratings[pair.id] ?? '-')]),
    ]
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(ballots), 'Anonymous ballots')

    XLSX.writeFile(workbook, `GIBEI_Voting_Results_${new Date().toISOString().slice(0, 10)}.xlsx`)
}

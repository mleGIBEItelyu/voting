// Builds the dashboard view from the server's aggregate tally:
// { registered, participated, ballots, candidates: [{ id, number, name, distribution[10] }] }
export function buildElectionResults({ registered, participated, ballots, candidates }) {
    const distribution = Array(10).fill(0)
    const candidatesById = new Map(candidates.map(candidate => {
        const item = { id: candidate.id, name: candidate.name, number: candidate.number, total: 0, ratingCount: 0, distribution: [...candidate.distribution] }
        candidate.distribution.forEach((count, index) => {
            item.ratingCount += count
            item.total += count * (index + 1)
            distribution[index] += count
        })
        return [candidate.id, item]
    }))

    const ranked = [...candidatesById.values()].map(candidate => ({
        ...candidate,
        average: candidate.ratingCount ? candidate.total / candidate.ratingCount : null,
    })).sort((a, b) => (b.average ?? -1) - (a.average ?? -1))
    const topAverage = ranked[0]?.average ?? null

    return {
        ranked,
        leaders: topAverage === null ? [] : ranked.filter(candidate => candidate.average === topAverage),
        distribution,
        candidatesById,
        registered,
        participated,
        turnout: registered ? (participated / registered) * 100 : null,
        ballots,
    }
}

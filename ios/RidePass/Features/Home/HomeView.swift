import SwiftUI

/// Startseite, in der Reihenfolge der Web-App (`/app/<token>`): Kopf, News,
/// der heutige Tag, Skills, Abo, Betrieb, Angebote, Challenge, Gutscheine,
/// Awards und die Saison.
struct HomeView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette

    var body: some View {
        Screen(topPadding: 0, statusBar: model.home == nil ? nil : palette.brand) {
            if let home = model.home {
                HomeHero(home: home)
                ViewingBanner()
                top(home)
                middle(home)
                bottom(home)
            } else {
                LoadingState(error: model.homeError) {
                    await model.refreshHome(force: true)
                }
            }
        }
        .toolbar(.hidden, for: .navigationBar)
    }

    @ViewBuilder private func top(_ home: Home) -> some View {
        ForEach(home.news.prefix(3)) { item in
            NewsCard(item: item)
        }
        if let today = home.today {
            TodayCard(today: today, home: home)
        }
        if let birthday = home.birthday {
            GreetingCardView(card: birthday)
        }
        if let holiday = home.holiday {
            GreetingCardView(card: holiday)
        }
        SkillsSection(skills: home.skills)
        if let konto = home.konto, home.isSelf {
            ForEach(konto.abos) { abo in
                ForWhomCard(abo: abo, persons: konto.persons)
            }
        }
    }

    @ViewBuilder private func middle(_ home: Home) -> some View {
        AboCard(home: home)
        if let occupancy = home.occupancy {
            OccupancyCard(occupancy: occupancy, opening: home.opening, vote: home.musicVote, hours: home.musicVoteActiveHours)
        } else if let vote = home.musicVote {
            Card {
                MusicVoteView(initial: vote, hours: home.musicVoteActiveHours)
            }
        }
        if home.beach != nil || home.beachOpening != nil {
            BeachCard(beach: home.beach, opening: home.beachOpening)
        }
        if let calculator = home.calculator {
            Card {
                Text(calculator.title)
                    .appFont(15, .bold)
                    .foregroundStyle(palette.text)
                Text(calculator.text)
                    .appFont(14)
                    .foregroundStyle(palette.soft)
            }
        }
        if !home.offers.isEmpty {
            SectionLabel("Angebote")
            ForEach(home.offers) { offer in
                OfferCard(offer: offer)
            }
        }
    }

    @ViewBuilder private func bottom(_ home: Home) -> some View {
        if let challenge = home.challenge {
            SectionHeader(title: "Challenge") {
                Button("alle ansehen") { model.tab = .challenges }
            }
            ChallengeTeaser(challenge: challenge)
        }
        VoucherTeasers(home: home)
        AwardsTeaser(home: home)
        SeasonCard(home: home)
        ForEach(home.notes, id: \.self) { note in
            Text(note)
                .appFont(13)
                .foregroundStyle(palette.muted)
        }
    }
}

// MARK: Kopf

private struct HomeHero: View {
    let home: Home

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            // Passen Ort und Temperaturen nicht nebeneinander (große Schrift), stehen sie untereinander.
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .center, spacing: 12) {
                    place
                    Spacer(minLength: 8)
                    temps
                }
                VStack(alignment: .leading, spacing: 4) {
                    place
                    HStack(spacing: 12) {
                        temps
                    }
                }
            }
            Text(home.greeting)
                .displayStyle(46, heavy: true)
                .foregroundStyle(Color.white)
                .lineLimit(2)
                .minimumScaleFactor(0.6)
            if home.persons.count > 1 {
                PersonSwitch(persons: home.persons)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 16)
        .padding(.top, 14)
        .padding(.bottom, 46)
        .background(HeroBackground())
        .padding(.horizontal, -16)
    }

    private var place: some View {
        Label(home.location, systemImage: "mappin.and.ellipse")
            .appFont(12, .semibold)
            .tracking(1)
            .textCase(.uppercase)
            .foregroundStyle(Color.white.opacity(0.85))
            .lineLimit(1)
    }

    @ViewBuilder private var temps: some View {
        if let air = home.temps.air {
            temp("Luft", air)
        }
        if let water = home.temps.water {
            temp("Wasser", water)
        }
    }

    private func temp(_ label: String, _ value: String) -> some View {
        HStack(spacing: 4) {
            Text(label)
                .foregroundStyle(Color.white.opacity(0.75))
            Text(value)
                .fontWeight(.bold)
                .foregroundStyle(Color.white)
        }
        .appFont(13)
        .accessibilityElement(children: .combine)
    }
}

/// Familie: zwischen sich, Kindern und Partner wechseln.
struct PersonSwitch: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let persons: [HomePerson]

    var body: some View {
        FlowLayout(spacing: 6) {
            ForEach(persons) { person in
                Button {
                    Task { await model.switchPerson(to: person.token) }
                } label: {
                    Text(person.name)
                        .appFont(13, .semibold)
                        .lineLimit(1)
                        .padding(.horizontal, 13)
                        .frame(minHeight: 34)
                        .foregroundStyle(person.current ? palette.onAccent : Color.white)
                        .background(person.current ? palette.accent : Color.white.opacity(0.16))
                        .clipShape(Capsule())
                        .frame(minHeight: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(person.current ? "\(person.name), ausgewählt" : person.name)
            }
        }
    }
}

// MARK: News

/// Gelesene News, nur ihre Nummern und nur auf diesem Gerät: Beim nächsten
/// Besuch stehen sie als eine Zeile da und lassen sich wieder aufklappen.
enum NewsRead {
    private static let key = "newsRead"

    private static var ids: [Int] {
        UserDefaults.standard.array(forKey: key) as? [Int] ?? []
    }

    static func contains(_ id: Int) -> Bool {
        ids.contains(id)
    }

    static func mark(_ id: Int) {
        var list = ids
        guard !list.contains(id) else { return }
        list.append(id)
        UserDefaults.standard.set(Array(list.suffix(50)), forKey: key)
    }

    static func clear() {
        UserDefaults.standard.removeObject(forKey: key)
    }
}

private struct NewsCard: View {
    @Environment(\.palette) private var palette
    let item: NewsItem
    @State private var open: Bool

    init(item: NewsItem) {
        self.item = item
        _open = State(initialValue: !NewsRead.contains(item.id))
    }

    var body: some View {
        Group {
            if open {
                full
            } else {
                collapsed
            }
        }
        .task(id: item.id) {
            // Nach vier Sekunden auf der Seite gilt die News als gelesen.
            guard open else { return }
            #if DEBUG
            if DemoMode.isOn { return }
            #endif
            try? await Task.sleep(nanoseconds: 4_000_000_000)
            if !Task.isCancelled { NewsRead.mark(item.id) }
        }
    }

    private var full: some View {
        Card {
            HStack(spacing: 8) {
                Image(systemName: "megaphone.fill")
                    .appFont(13)
                    .foregroundStyle(palette.accent)
                Text("News").eyebrowStyle(palette.muted)
                Spacer(minLength: 8)
                if let date = item.dateText {
                    Text(date)
                        .appFont(12)
                        .foregroundStyle(palette.muted)
                }
            }
            Text(item.title)
                .appFont(16, .bold)
                .foregroundStyle(palette.text)
            if let text = item.text, !text.isEmpty {
                Text(text)
                    .appFont(14)
                    .foregroundStyle(palette.soft)
            }
        }
        .accessibilityElement(children: .combine)
    }

    /// Schon gelesen: eine Zeile mit dem Titel, Tippen klappt die News wieder auf.
    private var collapsed: some View {
        Button {
            withAnimation(.easeInOut(duration: 0.2)) { open = true }
        } label: {
            HStack(spacing: 8) {
                Image(systemName: "megaphone.fill")
                    .appFont(13)
                    .foregroundStyle(palette.muted)
                Text(item.title)
                    .appFont(14, .semibold)
                    .foregroundStyle(palette.soft)
                    .lineLimit(1)
                Spacer(minLength: 8)
                Image(systemName: "chevron.down")
                    .appFont(12, .bold)
                    .foregroundStyle(palette.muted)
            }
            .padding(.horizontal, 16)
            .frame(minHeight: 44)
            .background(palette.card)
            .clipShape(RoundedRectangle(cornerRadius: 6))
            .overlay(RoundedRectangle(cornerRadius: 6).stroke(palette.line, lineWidth: 1))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("News, gelesen: \(item.title)")
        .accessibilityHint("Tippen zeigt den ganzen Text")
    }
}

// MARK: Dein Tag heute

private struct TodayCard: View {
    @Environment(\.palette) private var palette
    let today: Today
    let home: Home

    var body: some View {
        Card(highlighted: true, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text("Dein Tag heute").eyebrowStyle(palette.muted)
                Spacer(minLength: 8)
                Text(today.header)
                    .appFont(12)
                    .foregroundStyle(palette.muted)
            }
            HStack(alignment: .top, spacing: 8) {
                ForEach(today.stats.indices, id: \.self) { index in
                    stat(today.stats[index])
                }
            }
            if !today.text.isEmpty {
                Text(today.text)
                    .appFont(14)
                    .foregroundStyle(palette.soft)
            }
            if let record = today.recordText {
                Text(record)
                    .appFont(14, .bold)
                    .foregroundStyle(palette.accent)
            }
            if let cold = today.coldText {
                Text(cold)
                    .appFont(13)
                    .foregroundStyle(palette.muted)
            }
            if let unlocked = today.unlocked {
                unlockedRow(unlocked)
            }
            if let task = today.task {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(task.name)
                            .appFont(14, .bold)
                            .foregroundStyle(palette.text)
                        Spacer(minLength: 8)
                        Text(task.text)
                            .appFont(13)
                            .foregroundStyle(palette.muted)
                    }
                    ProgressBar(percent: task.percent, height: 8)
                }
            }
        }
    }

    private func stat(_ stat: Today.Stat) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .lastTextBaseline, spacing: 2) {
                Text(stat.value)
                    .displayStyle(36, heavy: true)
                    .foregroundStyle(palette.accent)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                if let small = stat.small {
                    Text(small)
                        .appFont(14, .bold)
                        .foregroundStyle(palette.accent)
                }
            }
            Text(stat.label)
                .appFont(12)
                .foregroundStyle(palette.muted)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private func unlockedRow(_ unlocked: Today.Unlocked) -> some View {
        let award = home.award(unlocked.awardIds.first)
        let row = ChevronRow {
            if let award {
                BadgeView(badge: award.badge, size: 44)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(unlocked.title)
                    .appFont(12)
                    .foregroundStyle(palette.muted)
                Text(unlocked.names)
                    .appFont(15, .bold)
                    .foregroundStyle(palette.text)
            }
        }
        if let award {
            NavigationLink(value: Route.award(award.id)) { row }
                .buttonStyle(.plain)
        } else {
            row
        }
    }
}

// MARK: Geburtstag und Feiertag

private struct GreetingCardView: View {
    @Environment(\.palette) private var palette
    let card: GreetingCard

    var body: some View {
        Card(highlighted: true, spacing: 10) {
            Text(card.label).eyebrowStyle(palette.muted)
            Text(card.title)
                .displayStyle(30)
                .foregroundStyle(palette.text)
            if let text = card.text, !text.isEmpty {
                Text(text)
                    .appFont(14)
                    .foregroundStyle(palette.soft)
            }
            if let gift = card.gift {
                NavigationLink(value: Route.voucher(gift.id)) {
                    HStack(spacing: 12) {
                        Image(systemName: "gift.fill")
                            .appFont(18)
                            .foregroundStyle(palette.accent)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(gift.title)
                                .appFont(15, .bold)
                                .foregroundStyle(palette.text)
                            Text(gift.validity)
                                .appFont(12)
                                .foregroundStyle(palette.muted)
                        }
                        Spacer(minLength: 8)
                        SmallAction(text: "Zeigen")
                    }
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
            ForEach(card.notes, id: \.self) { note in
                Text(note)
                    .appFont(13)
                    .foregroundStyle(palette.muted)
            }
            if let announce = card.announce {
                BirthdayAnnounce(initial: announce.on)
            }
        }
    }
}

/// Durchsage zum Geburtstag am Lift: an oder aus.
private struct BirthdayAnnounce: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let initial: Bool
    @State private var value: Bool?
    @State private var busy = false

    private var isOn: Bool { value ?? initial }

    var body: some View {
        HStack(spacing: 12) {
            Text(isOn ? "Beim ersten Scan am Lift gratulieren wir dir per Durchsage." : "Keine Durchsage am Lift.")
                .appFont(13)
                .foregroundStyle(palette.muted)
            Spacer(minLength: 8)
            Button(isOn ? "Lieber nicht" : "Doch gern") {
                toggle()
            }
            .buttonStyle(.appSmall)
            .disabled(busy)
        }
    }

    private func toggle() {
        let next = !isOn
        busy = true
        Task {
            do {
                try await model.api.run("PATCH", model.path("birthday"), body: ["announce": next])
                value = next
            } catch {
                await model.report(error)
            }
            busy = false
        }
    }
}

/// Kleine Marke „Zeigen“ in einer Zeile, die als Ganzes antippbar ist.
struct SmallAction: View {
    @Environment(\.palette) private var palette
    let text: String

    var body: some View {
        Text(text)
            .appFont(13, .bold)
            .foregroundStyle(palette.text)
            .padding(.horizontal, 14)
            .frame(minHeight: 34)
            .background(Skew(angle: 10).fill(palette.card))
            .overlay(Skew(angle: 10).stroke(palette.lineStrong, lineWidth: 1))
    }
}

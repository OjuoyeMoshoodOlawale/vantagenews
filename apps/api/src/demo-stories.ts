// Fictional stories for local testing. No real people; do not publish as news.
// section -> [photos, topic, second paragraph, quote, stories as "Headline|Opening sentence"]
export const SECTIONS: Record<string, [number[], string, string, string, string[]]> = {
  Politics: [[2, 8], 'Governance', 'Committee members say written submissions will be published before the next sitting.', 'People should be able to see how a decision was reached.', [
    'Ward meetings return as councils draft next year’s plans|Residents are being asked to rank roads, clinics and water points before budgets are fixed.',
    'Lawmakers seek clearer timelines for constituency projects|A motion asks that every project carry a start date, cost and expected completion.',
    'Election observers call for earlier training of poll staff|Groups say late training leaves too little time to practise with equipment.',
    'State assembly opens its committee hearings to the public|A trial will let residents attend and submit questions in writing.',
    'Parties debate new rules for internal primaries|Members disagree over how delegates should be chosen and verified.']],
  Business: [[3, 1], 'Economy', 'Traders say the effect will depend on transport costs and access to credit.', 'Predictable costs matter more to us than one good month.', [
    'Small manufacturers pool orders to cut input costs|A buying group lets members negotiate as one customer.',
    'Warehouse operators add cold rooms near major markets|New storage aims to reduce spoilage of vegetables and fish.',
    'Banks test faster account opening for cooperatives|Groups can submit member records once instead of visiting several times.',
    'Exporters ask for a single window for shipment papers|Firms say repeated checks add days before goods can leave.',
    'Market women adopt shared delivery to reach new buyers|Riders collect several orders at once, lowering the cost of each.']],
  Metro: [[4, 8], 'Transport', 'Community leaders want a named office that residents can contact when work stalls.', 'We only ask that someone tells us when it will be fixed.', [
    'Bus stops get route maps after commuter requests|Volunteers helped check the names and order of stops.',
    'Residents organise weekend clean-up of blocked drains|Households are sharing tools ahead of the rainy season.',
    'Street lighting trial brings night traders back|Vendors report longer opening hours along the pilot road.',
    'Water vendors and estates agree new delivery hours|The change is meant to ease congestion at narrow gates.',
    'Local clinic extends opening to Saturdays|Staff expect the change to help parents who work during the week.']],
  Sports: [[7], 'Football', 'Coaches say fitness and recovery will decide who keeps a place.', 'We have to earn it again every week.', [
    'Young goalkeeper earns first call to senior camp|Coaches praised calm handling during a month of trial matches.',
    'Schools athletics meet draws record entries|Organisers added extra heats to fit the sprint events.',
    'Women’s league clubs share training ground to save costs|Teams will alternate mornings under a new timetable.',
    'Basketball academy opens free holiday sessions|Players aged ten to sixteen can attend three days a week.',
    'Marathon route changes to protect runners from traffic|The revised course uses fewer major junctions.']],
  Entertainment: [[8, 5], 'Film', 'Producers say local audiences respond to familiar places and everyday speech.', 'Our streets already have the stories.', [
    'Community cinema screens short films by first-time directors|Six teams will present work made on modest budgets.',
    'Festival adds prize for original film music|Judges want to recognise composers working behind the scenes.',
    'Theatre group takes new play to market towns|Performances are staged outdoors in the late afternoon.',
    'Fashion students turn offcuts into a stage collection|The project highlights waste from tailoring shops.',
    'Radio drama returns with listeners choosing the ending|Audiences can vote after each weekly episode.']],
  Technology: [[5, 6], 'Innovation', 'Developers say the service must still work on basic phones and weak networks.', 'If it fails offline, it fails our users.', [
    'Farm advisory service sends alerts by text message|Messages cover rainfall, pests and planting windows.',
    'Repair hub trains young people to fix solar inverters|Trainees practise on faulty units donated by households.',
    'Developers build attendance tool for village schools|Records are saved on the device and uploaded later.',
    'Clinics trial appointment reminders in local languages|Patients choose the language when they register.',
    'Library computer lab reopens with volunteer mentors|Evening sessions focus on typing, spreadsheets and safety online.']],
  Education: [[6, 5], 'Schools', 'Teachers say regular practice matters more than a single new facility.', 'Pupils learn when they can try it themselves.', [
    'Reading clubs help pupils catch up after class|Older students volunteer to read with younger ones.',
    'Teachers share low-cost science experiments|A guide shows how to use everyday materials in lessons.',
    'Parents and schools agree plan to reduce absences|Families will receive a message when a child misses class.',
    'Vocational centre adds evening tailoring classes|Working adults can now attend after their shifts.',
    'Mathematics contest moves beyond memorised answers|Teams must explain how they reached each solution.']],
  Opinion: [[2, 1], 'Civic Life', 'Critics will say this takes time and money, and that concern deserves an answer.', 'Small promises kept are how trust is built.', [
    'Publish the budget in language people can read|A short summary would let more residents ask useful questions.',
    'Our roads need maintenance before new ceremonies|Repairing what exists is rarely celebrated and often neglected.',
    'Give young workers a fair first chance|Entry roles that demand years of experience shut people out.',
    'Markets deserve to be planned, not merely cleared|Traders should help design the places where they work.',
    'Public libraries are still worth funding|A quiet desk and reliable power remain out of reach for many.']],
  Investigations: [[3, 4], 'Accountability', 'Reporters compared notices and photographs; some records could not be obtained.', 'The sign has been there longer than any worker.', [
    'The borehole that appears on paper but gives no water|Residents say the listed site has no working pump.',
    'Who checks the quality of school desk deliveries?|Several classrooms received furniture that broke within a term.',
    'Delayed market stalls leave traders paying twice|Some sellers rent temporary space while waiting for allocations.',
    'Inside the queue for a simple land document|Applicants describe repeat visits and unclear fees.',
    'Streetlights counted, but many stay dark|A night survey found gaps along roads listed as completed.']],
  'Special Reports': [[1, 6], 'Development', 'This package looks at what is working, what is not and what could be copied.', 'Start with what people do every day, then design around it.', [
    'Feeding the city: the journey from farm to stall|A look at transport, storage and the losses along the way.',
    'Learning to work: skills beyond the classroom|Apprentices and employers describe what training misses.',
    'Power at the margins: how shops keep the lights on|Traders weigh fuel, batteries and solar panels.',
    'Moving millions: the daily commute|Riders explain the choices behind their routes.',
    'Water in the dry months|Households show how they store and share supplies.']],
  Explainers: [[2, 6], 'Explainer', 'The details differ between places, so check the current rule with the responsible office.', 'Ask what changes, who pays and when.', [
    'What happens to a bill before it becomes law?|A bill is read, examined in committee, passed and sent for assent.',
    'How does inflation affect what you can buy?|When prices rise faster than income, the same money buys less.',
    'What is a local government allocation?|It is money shared to councils to pay for services close to residents.',
    'How does a solar home system work?|Panels charge a battery, and an inverter supplies appliances.',
    'What does it mean to verify a news story?|Reporters check claims against documents, witnesses and more than one source.']],
};

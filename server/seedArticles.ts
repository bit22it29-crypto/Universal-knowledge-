import { KnowledgeArticle } from '../shared/types.ts';

export const SEED_ARTICLES: KnowledgeArticle[] = [
  {
    id: 'art-quantum-mechanics',
    slug: 'quantum-mechanics',
    title: 'Quantum Mechanics',
    disciplineId: 'disc-natural-sciences',
    disciplineName: 'Natural Sciences',
    subdisciplineName: 'Physics',
    topicPath: ['Natural Sciences', 'Physics', 'Quantum mechanics'],
    epistemicStatus: 'Scientific consensus',
    sourceClassification: 'Academic textbook',
    qualityScore: 98,
    shortDefinition:
      'The fundamental physical theory describing the behavior of matter and energy at atomic and subatomic scales, where physical observables are quantized and states evolve deterministically as probability amplitudes until measured.',
    detailedExplanation:
      'Quantum mechanics replaces classical Newtonian determinism with a mathematical framework built on complex Hilbert spaces and linear Hermitian operators. Instead of possessing simultaneously well-defined position and momentum trajectories, a quantum system is represented by a state vector |ψ⟩ whose temporal evolution follows the unitary Schrödinger equation. Upon measurement, observables yield discrete eigenvalues with probabilities determined by the Born rule, |⟨φ|ψ⟩|². Non-commuting observables obey Heisenberg uncertainty relations, and composite systems exhibit entanglement—non-classical correlations verified across Bell test experiments.',
    readingModes: {
      eli10:
        'At the tiniest scale inside atoms, nature does not move like tiny billiard balls. Instead, particles act a bit like ripples on a pond that carry probabilities of where they might show up when you look closely.',
      beginner:
        'Quantum mechanics explains how atoms, electrons, and photons behave. Energy comes in tiny packets called quanta, particles also behave like waves, and we can only calculate the probability of finding an electron at a given spot.',
      intermediate:
        'A quantum system is described by a wave function ψ(r,t) governed by the Schrödinger equation. Physical quantities correspond to operators, and non-commuting pairs such as position and momentum satisfy ΔxΔp ≥ ℏ/2. Quantum interference and entanglement distinguish quantum probability from classical statistical ignorance.',
      advanced:
        'Formulated in separable complex Hilbert space ℋ, pure states are rays |ψ⟩ ∈ ℋ and mixed states are positive trace-class density operators ρ with Tr(ρ)=1. Dynamics follow iℏ ∂t|ψ⟩ = H|ψ⟩ (or the Lindblad master equation for open systems), while POVMs generalize projective measurement.',
      university:
        'Canonical quantization maps Poisson brackets {q,p} to commutators [q̂,p̂]/iℏ. Symmetries act via projective unitary representations (Wigner theorem), yielding spin-statistics constraints, gauge invariance in the path-integral formulation, and decoherence mechanisms explaining the emergence of classical pointer states.',
      researcher:
        'Current foundational research probes quantum error correction thresholds, tensor-network entanglement entropy scaling, experimental Bell-inequality loophole closures, and the reconciliation of unitary quantum evolution with semiclassical black hole evaporation and quantum gravity.',
    },
    historicalDevelopment:
      'Quantum mechanics emerged between 1900 and 1927 to resolve anomalies classical physics could not explain: black-body ultraviolet catastrophe (Max Planck, 1900), the photoelectric effect (Albert Einstein, 1905), and discrete atomic spectra (Niels Bohr, 1913). In 1924 Louis de Broglie proposed matter waves, followed rapidly by matrix mechanics (Werner Heisenberg, Max Born, Pascual Jordan, 1925) and wave mechanics (Erwin Schrödinger, 1926). Paul Dirac unified special relativity with the electron wave equation in 1928, and John von Neumann formalized the Hilbert-space axioms in 1932.',
    fundamentalPrinciples: [
      'Quantization of action and discrete energy spectra in bound systems',
      'Wave–particle duality and quantum superposition of orthogonal states',
      'Unitary time evolution under the Hamiltonian operator',
      'Born probability rule linking complex amplitudes to empirical frequencies',
      'Heisenberg uncertainty principle for canonically conjugate observables',
      'Quantum entanglement and violation of local hidden-variable Bell inequalities',
    ],
    importantTheories: [
      {
        name: 'Copenhagen & Decoherence-Consistent Formalism',
        status: 'Established framework',
        summary: 'Operational framework treating unitary evolution plus environment-induced decoherence as sufficient for experimental predictions.',
      },
      {
        name: 'Many-Worlds (Everettian) Interpretation',
        status: 'Philosophical argument',
        summary: 'Proposes universal unitary evolution without wavefunction collapse, with measurement branching into non-interacting decoherent worlds.',
      },
      {
        name: 'De Broglie–Bohm Pilot-Wave Theory',
        status: 'Active hypothesis',
        summary: 'Nonlocal deterministic hidden-variable theory reproducing non-relativistic quantum predictions via guiding wave equations.',
      },
    ],
    mathematicalEquations: [
      {
        label: 'Time-Dependent Schrödinger Equation',
        formula: 'iℏ ∂|ψ(t)⟩/∂t = Ĥ |ψ(t)⟩',
        variables: 'ℏ reduced Planck constant, |ψ⟩ state vector, Ĥ Hamiltonian operator',
        domain: 'Non-relativistic quantum dynamics',
      },
      {
        label: 'Heisenberg–Robertson Uncertainty Relation',
        formula: 'σ_x · σ_p ≥ ℏ / 2',
        variables: 'σ_x position standard deviation, σ_p momentum standard deviation',
        domain: 'Operator non-commutativity',
      },
      {
        label: 'Born Probability Rule',
        formula: 'P(a_n) = |⟨a_n | ψ⟩|²',
        variables: '|a_n⟩ eigenstate of observable Â, P(a_n) measurement probability',
        domain: 'Quantum measurement',
      },
    ],
    practicalApplications: [
      'Semiconductor transistors, CMOS logic, and integrated microprocessors',
      'Lasers, fiber-optic telecommunications, and atomic clocks (GPS precision)',
      'Magnetic resonance imaging (MRI) using nuclear spin resonance',
      'Quantum cryptography (QKD) and superconducting/trapped-ion quantum processors',
    ],
    realWorldExamples: [
      'Flash memory relies on quantum tunneling of electrons across thin oxide barriers.',
      'LED lighting and solar photovoltaics operate via quantized semiconductor bandgaps.',
    ],
    importantContributors: [
      { name: 'Max Planck', era: '1858–1947', contribution: 'Introduced quantized energy elements E = hν for black-body radiation (1900).' },
      { name: 'Erwin Schrödinger', era: '1887–1961', contribution: 'Formulated the wave equation governing non-relativistic quantum states (1926).' },
      { name: 'Werner Heisenberg', era: '1901–1976', contribution: 'Developed matrix mechanics and discovered the uncertainty principle (1925–1927).' },
      { name: 'John Stewart Bell', era: '1928–1990', contribution: 'Derived testable inequalities distinguishing local realism from quantum entanglement (1964).' },
    ],
    scientificExperiments: [
      {
        name: 'Davisson–Germer Electron Diffraction',
        year: '1927',
        researchers: 'Clinton Davisson & Lester Germer',
        summary: 'Scattered low-energy electrons off a crystalline nickel target.',
        outcome: 'Observed Bragg diffraction interference peaks, directly confirming de Broglie matter waves.',
      },
      {
        name: 'Loophole-Free Bell Tests',
        year: '2015',
        researchers: 'Hensen et al. (Delft), Giustina et al. (Vienna), Shalm et al. (NIST)',
        summary: 'Simultaneously closed locality and detection loopholes with entangled photons and spins.',
        outcome: 'Confirmed statistically significant violation of Bell inequalities, ruling out local hidden variables.',
      },
    ],
    supportingEvidence: [
      'Precision agreement of quantum electrodynamics (QED) with the electron anomalous magnetic moment to >12 significant digits.',
      'Spectroscopic line predictions, Bose–Einstein condensation, and superconducting Josephson junctions.',
    ],
    opposingEvidence: [
      'No empirical falsification of standard quantum mechanics exists in tested regimes; tension arises only when coupling quantum matter to classical general relativity.',
    ],
    relatedTopics: [
      { id: 'art-information-theory', title: 'Information Theory', relationship: 'Extends into quantum entropy and qubits' },
      { id: 'art-quantum-computing', title: 'Quantum Computing', relationship: 'Application of unitary gates and entanglement' },
      { id: 'art-black-holes', title: 'Black Holes & Hawking Radiation', relationship: 'Tension with unitarity and spacetime curvature' },
    ],
    controversiesAndOpenQuestions: [
      'The quantum measurement problem: whether collapse is physical, epistemic, or emergent from decoherence.',
      'Reconciling quantum unitarity with diffeomorphism-invariant general relativity (quantum gravity).',
    ],
    latestResearch: [
      'Below-threshold surface-code quantum error correction demonstrations in superconducting qubit arrays (2024–2025).',
      'Macroscopic optomechanical entanglement tests probing gravitational decoherence limits.',
    ],
    citations: [
      {
        id: 'cit-qm-1',
        title: 'Principles of Quantum Mechanics',
        authors: 'P. A. M. Dirac',
        year: '1930',
        venue: 'Oxford University Press',
        classification: 'Academic textbook',
      },
      {
        id: 'cit-qm-2',
        title: 'Loophole-free Bell inequality violation using electron spins separated by 1.3 kilometres',
        authors: 'B. Hensen et al.',
        year: '2015',
        venue: 'Nature 526, 682–686',
        doi: '10.1038/nature15759',
        url: 'https://doi.org/10.1038/nature15759',
        classification: 'Primary research',
      },
    ],
    furtherReading: [
      { title: 'The Feynman Lectures on Physics, Vol. III', author: 'Richard P. Feynman', type: 'Open Educational Text', url: 'https://www.feynmanlectures.caltech.edu/III_toc.html' },
      { title: 'Quantum Computation and Quantum Information', author: 'Nielsen & Chuang', type: 'Graduate Textbook' },
    ],
    versions: [
      { version: 1, updatedAt: '2026-10-12', editor: 'Editorial Physics Board', summary: 'Initial peer-verified synthesis with Bell test citations.' },
      { version: 2, updatedAt: '2026-11-28', editor: 'Dr. Elena Rostova', summary: 'Added decoherence-consistent formalism and error-correction research updates.' },
    ],
    updatedAt: '2026-11-28',
    coverImage: '/src/assets/images/discipline_physics_quantum_1796284445882.jpg',
  },
  {
    id: 'art-information-theory',
    slug: 'information-theory',
    title: 'Information Theory',
    disciplineId: 'disc-mathematics',
    disciplineName: 'Mathematics',
    subdisciplineName: 'Probability, Information & Strategy',
    topicPath: ['Mathematics', 'Probability, Information & Strategy', 'Information theory'],
    epistemicStatus: 'Scientific consensus',
    sourceClassification: 'Primary research',
    qualityScore: 97,
    shortDefinition:
      'The mathematical theory quantifying information content, lossless data compression limits, and reliable communication rates across noisy channels.',
    detailedExplanation:
      'Founded by Claude Shannon in 1948, information theory formalizes information independent of semantic meaning using probability distributions. Shannon entropy H(X) measures average surprise and sets the fundamental lower bound on lossless compression. Mutual information I(X;Y) quantifies shared dependence between random variables, defining channel capacity C—the supremum rate at which error-free communication is achievable with forward error-correcting codes.',
    readingModes: {
      eli10:
        'Information theory asks: how small can you shrink a message without losing any pieces, and how can you send it across a noisy room so your friend still hears every word right?',
      beginner:
        'Information theory measures data in bits. Predictable patterns can be compressed tightly, while noisy connections need extra check bits so errors can be detected and repaired.',
      intermediate:
        'Shannon entropy H(X) = -∑ p(x) log₂ p(x) gives the minimum average bits per symbol needed for lossless coding. For noisy channels, the noisy-channel coding theorem proves arbitrarily low error rates for any rate R < C.',
      advanced:
        'Core quantities include Kullback–Leibler divergence D_KL(P‖Q), differential entropy, rate-distortion functions R(D), and Fano’s inequality bounding error probability via conditional entropy.',
      university:
        'Typicality (AEP) underpins source and channel coding proofs. Extensions cover multi-terminal network information theory (Slepian–Wolf, Wyner–Ziv), algorithmic Kolmogorov complexity, and von Neumann quantum entropy S(ρ) = -Tr(ρ log ρ).',
      researcher:
        'Modern frontiers examine finite-blocklength channel dispersion, polar and LDPC capacity-approaching codes, the information bottleneck in deep learning, and holographic entanglement entropy in AdS/CFT.',
    },
    historicalDevelopment:
      'Building on Harry Nyquist (1924) and Ralph Hartley (1928) at Bell Labs, Claude Shannon published "A Mathematical Theory of Communication" in 1948, unifying communication engineering with statistical mechanics’ entropy formulation.',
    fundamentalPrinciples: [
      'Information as reduction in statistical uncertainty',
      'Asymptotic Equipartition Property (AEP) and typical sets',
      'Source–channel separation theorem for point-to-point links',
      'Data processing inequality: post-processing cannot create information',
    ],
    importantTheories: [
      {
        name: 'Noisy-Channel Coding Theorem',
        status: 'Scientific consensus',
        summary: 'Establishes a sharp capacity boundary C below which arbitrarily reliable transmission is possible.',
      },
      {
        name: 'Landauer’s Principle',
        status: 'Established framework',
        summary: 'Connects information erasure to physical thermodynamics: erasing one bit dissipates at least k_B T ln 2 of heat.',
      },
    ],
    mathematicalEquations: [
      {
        label: 'Shannon Entropy',
        formula: 'H(X) = -∑ p(x) log₂ p(x)',
        variables: 'p(x) probability mass function over alphabet 𝒳; units in bits',
        domain: 'Discrete source coding',
      },
      {
        label: 'Shannon–Hartley Channel Capacity',
        formula: 'C = B log₂(1 + S/N)',
        variables: 'B bandwidth (Hz), S/N signal-to-noise power ratio',
        domain: 'Additive white Gaussian noise channel',
      },
    ],
    practicalApplications: [
      'Lossless compression (ZIP, PNG, Zstandard) and lossy media codecs (JPEG, AV1, Opus)',
      '5G/Wi-Fi/deep-space error-correcting codes (LDPC, Turbo, Polar codes)',
      'Cross-entropy loss functions in machine learning and LLM training',
    ],
    realWorldExamples: [
      'Voyager spacecraft transmit images over billions of kilometers near the Shannon limit using concatenated error-correcting codes.',
    ],
    importantContributors: [
      { name: 'Claude Shannon', era: '1916–2001', contribution: 'Created information theory, defined bit entropy and channel capacity (1948).' },
      { name: 'David Huffman', era: '1925–1999', contribution: 'Constructed optimal prefix-free entropy coding (1952).' },
      { name: 'Rolf Landauer', era: '1927–1999', contribution: 'Demonstrated thermodynamic cost of logically irreversible computation (1961).' },
    ],
    scientificExperiments: [
      {
        name: 'Landauer Erasure Micro-Bead Experiment',
        year: '2012',
        researchers: 'Bérut et al.',
        summary: 'Trapped a single colloidal silica bead in a double-well optical potential representing 1 bit.',
        outcome: 'Measured heat dissipation converging to the k_B T ln 2 Landauer bound.',
      },
    ],
    supportingEvidence: [
      'Decades of telecommunication systems operating within fractions of a decibel of the Shannon limit.',
    ],
    opposingEvidence: [
      'Mathematical theorems hold unconditionally under stated probabilistic assumptions; practical deviations occur only under non-ergodic or adversarial channels.',
    ],
    relatedTopics: [
      { id: 'art-quantum-mechanics', title: 'Quantum Mechanics', relationship: 'Von Neumann entropy & Landauer thermodynamics' },
      { id: 'art-machine-learning', title: 'Machine Learning & Deep Learning', relationship: 'Cross-entropy and mutual information objectives' },
      { id: 'art-quantum-computing', title: 'Quantum Computing', relationship: 'Holevo bound and quantum error correction' },
    ],
    controversiesAndOpenQuestions: [
      'General multi-user network capacity regions remain open for arbitrary interference channels.',
      'Role of mutual information compression in deep neural network generalization.',
    ],
    latestResearch: [
      'Information-theoretic scaling laws for autoregressive language models and semantic compression.',
    ],
    citations: [
      {
        id: 'cit-it-1',
        title: 'A Mathematical Theory of Communication',
        authors: 'C. E. Shannon',
        year: '1948',
        venue: 'Bell System Technical Journal 27(3), 379–423',
        doi: '10.1002/j.1538-7305.1948.tb01338.x',
        url: 'https://doi.org/10.1002/j.1538-7305.1948.tb01338.x',
        classification: 'Primary research',
      },
    ],
    furtherReading: [
      { title: 'Elements of Information Theory', author: 'Thomas M. Cover & Joy A. Thomas', type: 'Academic Textbook' },
    ],
    versions: [
      { version: 1, updatedAt: '2026-11-10', editor: 'Mathematics Editorial Desk', summary: 'Verified Shannon equations and Landauer experimental citation.' },
    ],
    updatedAt: '2026-11-10',
  },
  {
    id: 'art-evolution-genetics',
    slug: 'evolution-and-molecular-genetics',
    title: 'Evolution and Molecular Genetics',
    disciplineId: 'disc-natural-sciences',
    disciplineName: 'Natural Sciences',
    subdisciplineName: 'Biology',
    topicPath: ['Natural Sciences', 'Biology', 'Evolution & Genetics'],
    epistemicStatus: 'Scientific consensus',
    sourceClassification: 'Peer-reviewed research',
    qualityScore: 99,
    shortDefinition:
      'The unified biological framework explaining how heritable DNA sequence variation, mutation, natural selection, genetic drift, and gene flow generate biodiversity and adaptation across generations.',
    detailedExplanation:
      'Modern evolutionary biology integrates Darwinian natural selection with Mendelian inheritance and molecular genetics. Heritable information resides in nucleic acid sequences (DNA and RNA). Replication errors, recombination, mobile genetic elements, and horizontal gene transfer generate variation; selection, drift, migration, and developmental constraints alter allele frequencies across populations over time, producing speciation and phylogenetic divergence.',
    readingModes: {
      eli10:
        'Living things pass a DNA recipe book to their children. Tiny copying changes happen by chance, and helpful traits help organisms survive and pass those traits along.',
      beginner:
        'DNA stores genetic instructions. Mutations create small differences between individuals. When an environment favors certain traits, those individuals reproduce more—driving evolution over many generations.',
      intermediate:
        'Population genetics tracks allele frequencies p and q under Hardy–Weinberg equilibrium deviations caused by selection (s), mutation (μ), migration (m), and finite-population drift (1/2N_e).',
      advanced:
        'Molecular evolution combines neutral theory (Kimura) with comparative genomics, dN/dS ratios for purifying vs. positive selection, and evo-devo regulatory network rewiring.',
      university:
        'Coalescent theory reconstructs genealogies backward in time; quantitative genetics partitions phenotypic variance into additive, dominance, and epistatic components via Fisher’s fundamental theorem and Price’s equation.',
      researcher:
        'Active research examines omnigenic complex-trait architectures, transgenerational epigenetic stability, ancient DNA paleogenomics, and CRISPR-enabled synthetic evolutionary dynamics.',
    },
    historicalDevelopment:
      'Charles Darwin and Alfred Russel Wallace formulated natural selection in 1858–1859, while Gregor Mendel established particulate inheritance in 1866. The Modern Synthesis (1930s–1940s; Fisher, Haldane, Wright, Dobzhansky, Mayr) united both mathematically. Rosalind Franklin, James Watson, and Francis Crick elucidated DNA’s double-helix structure in 1953.',
    fundamentalPrinciples: [
      'Descent with modification from common ancestry',
      'Particulate genetic inheritance encoded in nucleotide triplets',
      'Natural selection acting on differential reproductive fitness',
      'Neutral genetic drift dominating molecular sequence divergence in small effective populations',
    ],
    importantTheories: [
      {
        name: 'Modern Evolutionary Synthesis',
        status: 'Scientific consensus',
        summary: 'Unifies Mendelian genetics, population genetics, systematics, and paleontology.',
      },
      {
        name: 'Neutral Theory of Molecular Evolution',
        status: 'Established framework',
        summary: 'Motoo Kimura’s model showing most molecular substitutions are selectively neutral and fixed by drift.',
      },
    ],
    mathematicalEquations: [
      {
        label: 'Hardy–Weinberg Equilibrium',
        formula: 'p² + 2pq + q² = 1',
        variables: 'p, q allele frequencies at a biallelic locus under random mating and zero evolutionary forces',
        domain: 'Population genetics',
      },
      {
        label: 'Price Equation',
        formula: 'Δz̄ = Cov(w_i, z_i)/w̄ + E(w_i Δz_i)/w̄',
        variables: 'w_i fitness, z_i trait value, Δz̄ change in mean phenotype',
        domain: 'Evolutionary dynamics',
      },
    ],
    practicalApplications: [
      'Phylogenetic tracking of viral variants and antimicrobial resistance',
      'CRISPR-Cas9 genome editing and agricultural crop resilience',
      'Cancer clonal evolution modeling and targeted oncology therapies',
    ],
    realWorldExamples: [
      'Lactase persistence evolved independently in pastoralist human populations within the past 10,000 years via convergent regulatory mutations.',
    ],
    importantContributors: [
      { name: 'Charles Darwin', era: '1809–1882', contribution: 'Established evolution by natural selection in On the Origin of Species (1859).' },
      { name: 'Rosalind Franklin', era: '1920–1958', contribution: 'Captured Photo 51 X-ray diffraction confirming DNA’s helical geometry (1952).' },
      { name: 'Motoo Kimura', era: '1924–1994', contribution: 'Formulated the neutral theory of molecular evolution (1968).' },
    ],
    scientificExperiments: [
      {
        name: 'Luria–Delbrück Fluctuation Test',
        year: '1943',
        researchers: 'Salvador Luria & Max Delbrück',
        summary: 'Measured bacteriophage-resistant bacterial colonies across parallel cultures.',
        outcome: 'Proved mutations arise randomly prior to selection rather than being induced by the selective agent.',
      },
      {
        name: 'E. coli Long-Term Evolution Experiment (LTEE)',
        year: '1988–present',
        researchers: 'Richard Lenski',
        summary: 'Propagated 12 bacterial populations over >75,000 generations.',
        outcome: 'Directly observed fitness trajectories, parallel mutations, and novel metabolic innovation (citrate utilization).',
      },
    ],
    supportingEvidence: [
      'Nested phylogenetic trees corroborated independently by morphology, fossils, and whole-genome sequencing.',
      'Universal genetic code and conserved ribosomal RNA across all domains of life.',
    ],
    opposingEvidence: [
      'Alternative hypotheses of non-evolutionary special origin lack empirical support in peer-reviewed biological science.',
    ],
    relatedTopics: [
      { id: 'art-neuroscience-consciousness', title: 'Neuroscience & Consciousness', relationship: 'Evolutionary emergence of nervous systems' },
      { id: 'art-game-theory', title: 'Game Theory', relationship: 'Evolutionarily stable strategies (ESS)' },
      { id: 'art-synthetic-biology', title: 'Synthetic Biology & CRISPR', relationship: 'Application of molecular genetics' },
    ],
    controversiesAndOpenQuestions: [
      'Relative weight of Extended Evolutionary Synthesis factors (plasticity, niche construction, epigenetic inheritance) versus standard population genetics.',
    ],
    latestResearch: [
      'Pangenome reference graphs capturing structural diversity across human populations (Human Pangenome Reference Consortium).',
    ],
    citations: [
      {
        id: 'cit-ev-1',
        title: 'Molecular Structure of Nucleic Acids: A Structure for Deoxyribose Nucleic Acid',
        authors: 'J. D. Watson & F. H. C. Crick',
        year: '1953',
        venue: 'Nature 171, 737–738',
        doi: '10.1038/171737a0',
        url: 'https://doi.org/10.1038/171737a0',
        classification: 'Primary research',
      },
    ],
    furtherReading: [
      { title: 'Evolution', author: 'Douglas J. Futuyma & Mark Kirkpatrick', type: 'University Textbook' },
    ],
    versions: [
      { version: 1, updatedAt: '2026-11-15', editor: 'Biological Sciences Board', summary: 'Completed LTEE and pangenome synthesis.' },
    ],
    updatedAt: '2026-11-15',
  },
  {
    id: 'art-neuroscience-consciousness',
    slug: 'neuroscience-and-consciousness',
    title: 'Neuroscience and Consciousness',
    disciplineId: 'disc-medicine',
    disciplineName: 'Medicine and Human Biology',
    subdisciplineName: 'Neuroscience',
    topicPath: ['Medicine and Human Biology', 'Neuroscience', 'Consciousness studies'],
    epistemicStatus: 'Disputed / evolving',
    sourceClassification: 'Peer-reviewed research',
    qualityScore: 95,
    clinicalDisclaimer:
      'Educational synthesis of cognitive and systems neuroscience; not intended as clinical neurology or medical diagnostic advice.',
    shortDefinition:
      'The interdisciplinary investigation of how distributed electrochemical activity across billions of cortical and subcortical neurons produces perception, memory, cognition, and subjective conscious experience.',
    detailedExplanation:
      'Neuroscience characterizes the brain as a multi-scale dynamical network: ion-channel conductances drive action potentials along axons, synaptic plasticity (LTP/LTD) reshapes circuit weights, and thalamocortical loops coordinate global brain states. While neural correlates of consciousness (NCCs)—brain mechanisms minimally sufficient for specific conscious percepts—are increasingly mapped via fMRI, intracranial EEG, and perturbation metrics, no single explanatory theory of phenomenal subjectivity commands universal consensus.',
    readingModes: {
      eli10:
        'Your brain holds about 86 billion tiny cells called neurons that pass electrical and chemical messages like an enormous city of lights, letting you think, feel, remember, and experience the world.',
      beginner:
        'Neurons communicate across tiny gaps called synapses. Together they form networks that process vision, language, emotion, and attention. Scientists study how these circuits create conscious awareness.',
      intermediate:
        'Action potentials follow Hodgkin–Huxley membrane ion kinetics, while Hebbian spike-timing-dependent plasticity updates synaptic efficacy. Competing theories such as Global Neuronal Workspace and Integrated Information Theory attempt to explain conscious access.',
      advanced:
        'Neural computation spans microcircuit canonical motifs, predictive coding hierarchies minimizing variational free energy, and macro-scale functional connectomes measured via PCI (Perturbational Complexity Index).',
      university:
        'Contrasts between frontoparietal global ignition models (GNWT) and posterior hot-zone integrated-cause-effect structures (IIT 4.0) are tested via adversarial preregistered neuroimaging collaborations (COGITATE).',
      researcher:
        'Open questions center on bridging dynamical neural manifolds to phenomenal qualia, testing causal sufficiency with closed-loop optogenetics/TMS-EEG, and evaluating computational functionalism in artificial architectures.',
    },
    historicalDevelopment:
      'Santiago Ramón y Cajal established the neuron doctrine in the late 19th century. Alan Hodgkin and Andrew Huxley modeled action potential electrophysiology in 1952. Cognitive neuroscience crystallized in the late 20th century, and Francis Crick and Christof Koch initiated empirical NCC research in 1990.',
    fundamentalPrinciples: [
      'Neuron doctrine: discrete cellular units communicating across chemical and electrical synapses',
      'Distributed cortical specialization paired with long-range thalamocortical integration',
      'Experience-dependent synaptic plasticity underlying learning and memory consolidation',
    ],
    importantTheories: [
      {
        name: 'Global Neuronal Workspace Theory (GNWT)',
        status: 'Active hypothesis',
        summary: 'Proposes consciousness arises when sensory information is amplified and broadcast across frontoparietal associative networks.',
      },
      {
        name: 'Integrated Information Theory (IIT)',
        status: 'Active hypothesis',
        summary: 'Identifies consciousness with a system’s irreducible cause-effect power (Φ), prioritizing posterior cortical grids.',
      },
      {
        name: 'Predictive Processing / Active Inference',
        status: 'Established framework',
        summary: 'Models perception and action as hierarchical Bayesian inference minimizing prediction error.',
      },
    ],
    mathematicalEquations: [
      {
        label: 'Hodgkin–Huxley Membrane Current',
        formula: 'C_m (dV/dt) = I_ext - g_Na m³h(V - E_Na) - g_K n⁴(V - E_K) - g_L(V - E_L)',
        variables: 'C_m capacitance, V membrane voltage, m,h,n gating variables, E reversal potentials',
        domain: 'Cellular neurophysiology',
      },
    ],
    practicalApplications: [
      'Deep brain stimulation (DBS) for Parkinson’s disease and treatment-resistant disorders',
      'Brain–computer interfaces (BCIs) restoring speech and motor control in paralysis',
      'Anesthesia depth monitoring using perturbational complexity',
    ],
    realWorldExamples: [
      'TMS–EEG Perturbational Complexity Index reliably distinguishes conscious wakefulness and REM dreaming from deep NREM sleep and general anesthesia.',
    ],
    importantContributors: [
      { name: 'Santiago Ramón y Cajal', era: '1852–1934', contribution: 'Revealed individual neurons and directional signaling polarity (1888).' },
      { name: 'Alan Hodgkin & Andrew Huxley', era: '1952', contribution: 'Formulated differential equations for the squid giant axon action potential.' },
      { name: 'Stanislas Dehaene', era: '1965–present', contribution: 'Co-developed Global Neuronal Workspace empirical signatures.' },
    ],
    scientificExperiments: [
      {
        name: 'COGITATE Adversarial Collaboration',
        year: '2023–2025',
        researchers: 'Melloni, Mudrik, Pitts, Tononi, Dehaene et al.',
        summary: 'Preregistered multi-lab fMRI, MEG, and intracranial EEG tests pitting GNWT against IIT predictions.',
        outcome: 'Found sustained visual representation in posterior cortex alongside brief frontal onset signatures, challenging parts of both theories.',
      },
    ],
    supportingEvidence: [
      'Direct lesion, TMS, and intracranial stimulation studies causally altering perceptual awareness.',
    ],
    opposingEvidence: [
      'The "hard problem" of why physical information processing feels like subjective experience remains philosophically and empirically unresolved.',
    ],
    relatedTopics: [
      { id: 'art-machine-learning', title: 'Machine Learning & Deep Learning', relationship: 'Inspired artificial neural architectures' },
      { id: 'art-philosophy-epistemology', title: 'Philosophy of Mind & Epistemology', relationship: 'Mind–body problem and qualia' },
      { id: 'art-evolution-genetics', title: 'Evolution and Molecular Genetics', relationship: 'Comparative neurobiology across species' },
    ],
    controversiesAndOpenQuestions: [
      'Whether consciousness is substrate-independent (computational functionalism) or tied to biological thermodynamics.',
      'Empirical falsifiability critiques surrounding Integrated Information Theory’s mathematical axioms.',
    ],
    latestResearch: [
      'High-density Neuropixels recordings of whole-brain decision dynamics and high-bandwidth intracortical speech BCIs.',
    ],
    citations: [
      {
        id: 'cit-nc-1',
        title: 'A quantitative description of membrane current and its application to conduction and excitation in nerve',
        authors: 'A. L. Hodgkin & A. F. Huxley',
        year: '1952',
        venue: 'Journal of Physiology 117(4), 500–544',
        doi: '10.1113/jphysiol.1952.sp004764',
        url: 'https://doi.org/10.1113/jphysiol.1952.sp004764',
        classification: 'Primary research',
      },
    ],
    furtherReading: [
      { title: 'Principles of Neural Science', author: 'Eric Kandel et al.', type: 'Academic Textbook' },
    ],
    versions: [
      { version: 1, updatedAt: '2026-11-22', editor: 'Neuroscience & Cognitive Board', summary: 'Added COGITATE adversarial test findings.' },
    ],
    updatedAt: '2026-11-22',
    coverImage: '/src/assets/images/discipline_neuroscience_ai_1796284446565.jpg',
  },
  {
    id: 'art-machine-learning',
    slug: 'machine-learning-and-deep-learning',
    title: 'Machine Learning and Deep Learning',
    disciplineId: 'disc-computer-science',
    disciplineName: 'Computer Science and Technology',
    subdisciplineName: 'Artificial Intelligence & Data Systems',
    topicPath: ['Computer Science and Technology', 'Artificial Intelligence', 'Machine learning & Deep learning'],
    epistemicStatus: 'Established framework',
    sourceClassification: 'Peer-reviewed research',
    qualityScore: 96,
    shortDefinition:
      'Computational methods that learn predictive and generative statistical representations from empirical data via optimization, with deep learning utilizing multi-layer differentiable neural architectures.',
    detailedExplanation:
      'Machine learning replaces hand-coded rules with parameterized function approximators f_θ(x) trained to minimize empirical risk over data distributions. Deep learning stacks nonlinear transformations—convolutional filters, residual blocks, and Transformer self-attention layers—trained end-to-end via backpropagation and stochastic gradient descent. Scaling laws demonstrate predictable reductions in cross-entropy loss with compute, parameters, and dataset quality, though questions of reasoning robustness and alignment remain active research frontiers.',
    readingModes: {
      eli10:
        'Instead of giving a computer step-by-step instructions, machine learning shows it thousands of examples so it learns patterns on its own—like how a child learns to recognize cats after seeing many pictures.',
      beginner:
        'Machine learning algorithms adjust internal numbers (weights) to reduce mistakes on training examples. Deep learning uses many stacked layers inspired loosely by brain networks to understand images, speech, and text.',
      intermediate:
        'Supervised learning minimizes loss L(θ) = E[(f_θ(x) - y)²] or cross-entropy using gradient descent ∇_θ L. Transformers compute scaled dot-product attention softmax(QKᵀ/√d_k)V to model long-range token dependencies.',
      advanced:
        'Generalization in overparameterized regimes exhibits double descent and implicit bias of Adam/SGD toward flat minima, while diffusion models reverse stochastic differential equations to sample complex data manifolds.',
      university:
        'Statistical learning theory bounds generalization error via VC dimension and Rademacher complexity; modern architectures combine pretraining, RLHF/DPO preference optimization, and retrieval augmentation.',
      researcher:
        'Frontier topics include mechanistic interpretability of superposition features, test-time compute scaling, formal verification of safety properties, and autonomous scientific hypothesis generation.',
    },
    historicalDevelopment:
      'Roots span Frank Rosenblatt’s Perceptron (1958), Rumelhart, Hinton, and Williams’ popularization of backpropagation (1986), LeCun’s convolutional networks (1989–1998), AlexNet’s GPU ImageNet breakthrough (2012), and Vaswani et al.’s Transformer architecture (2017).',
    fundamentalPrinciples: [
      'Empirical risk minimization and bias–variance trade-off',
      'Automatic differentiation via reverse-mode backpropagation',
      'Distributed representation learning across hierarchical layers',
      'Attention mechanisms enabling parallel sequence modeling',
    ],
    importantTheories: [
      {
        name: 'Statistical Learning Theory (PAC / VC)',
        status: 'Scientific consensus',
        summary: 'Formalizes sample complexity and learnability bounds for hypothesis classes.',
      },
      {
        name: 'Scaling Hypothesis for General Intelligence',
        status: 'Active hypothesis',
        summary: 'Proposes that scaling compute, data, and architectures yields qualitatively general reasoning capabilities.',
      },
    ],
    mathematicalEquations: [
      {
        label: 'Scaled Dot-Product Attention',
        formula: 'Attention(Q, K, V) = softmax(QKᵀ / √d_k) V',
        variables: 'Q queries, K keys, V values, d_k key dimension',
        domain: 'Transformer architectures',
      },
      {
        label: 'Gradient Descent Update',
        formula: 'θ_{t+1} = θ_t - η ∇_θ ℒ(θ_t)',
        variables: 'θ parameters, η learning rate, ℒ objective loss',
        domain: 'Optimization',
      },
    ],
    practicalApplications: [
      'Protein structure prediction (AlphaFold) and molecular drug discovery',
      'Medical imaging triage, machine translation, and code synthesis',
      'Weather medium-range forecasting and robotics perception/control',
    ],
    realWorldExamples: [
      'AlphaFold 2 predicted 3D structures for over 200 million proteins, transforming structural biology.',
    ],
    importantContributors: [
      { name: 'Geoffrey Hinton', era: '1947–present', contribution: 'Pioneered backpropagation, Boltzmann machines, and deep representation learning.' },
      { name: 'Yann LeCun', era: '1960–present', contribution: 'Developed convolutional neural networks for visual recognition.' },
      { name: 'Ashish Vaswani et al.', era: '2017', contribution: 'Introduced the self-attention Transformer architecture.' },
    ],
    scientificExperiments: [
      {
        name: 'ImageNet Large Scale Visual Recognition Challenge (AlexNet)',
        year: '2012',
        researchers: 'Alex Krizhevsky, Ilya Sutskever & Geoffrey Hinton',
        summary: 'Trained a deep GPU-accelerated CNN on 1.2 million labeled images.',
        outcome: 'Cut top-5 error rate from ~26% to 15.3%, catalyzing the modern deep learning era.',
      },
    ],
    supportingEvidence: [
      'Reproducible state-of-the-art performance across vision, natural language, protein folding, and weather forecasting benchmarks.',
    ],
    opposingEvidence: [
      'Critics note fragility under out-of-distribution shifts, hallucinated outputs without grounding, and high energy/data requirements compared to biological brains.',
    ],
    relatedTopics: [
      { id: 'art-information-theory', title: 'Information Theory', relationship: 'Cross-entropy and KL-divergence foundations' },
      { id: 'art-neuroscience-consciousness', title: 'Neuroscience & Consciousness', relationship: 'Comparison of biological vs. artificial cognition' },
      { id: 'art-agi-safety', title: 'Artificial General Intelligence', relationship: 'Extends toward general reasoning and alignment' },
    ],
    controversiesAndOpenQuestions: [
      'Whether autoregressive next-token prediction suffices for causal world models and robust mathematical reasoning.',
      'Environmental energy footprint, copyright governance, and AI alignment guarantees.',
    ],
    latestResearch: [
      'Test-time verification search, multimodal world models, and sparse autoencoder mechanistic interpretability.',
    ],
    citations: [
      {
        id: 'cit-ml-1',
        title: 'Attention Is All You Need',
        authors: 'A. Vaswani et al.',
        year: '2017',
        venue: 'Advances in Neural Information Processing Systems (NeurIPS 30)',
        url: 'https://arxiv.org/abs/1706.03762',
        classification: 'Primary research',
      },
    ],
    furtherReading: [
      { title: 'Deep Learning', author: 'Ian Goodfellow, Yoshua Bengio & Aaron Courville', type: 'Open Academic Textbook', url: 'https://www.deeplearningbook.org/' },
    ],
    versions: [
      { version: 1, updatedAt: '2026-11-25', editor: 'Computing & AI Editorial Group', summary: 'Verified Transformer and AlphaFold citations.' },
    ],
    updatedAt: '2026-11-25',
  },
  {
    id: 'art-black-holes',
    slug: 'black-holes-and-relativity',
    title: 'General Relativity and Black Holes',
    disciplineId: 'disc-space',
    disciplineName: 'Space and the Universe',
    subdisciplineName: 'Cosmology & High-Energy Phenomena',
    topicPath: ['Space and the Universe', 'Cosmology & High-Energy Phenomena', 'Black holes'],
    epistemicStatus: 'Scientific consensus',
    sourceClassification: 'Peer-reviewed research',
    qualityScore: 98,
    shortDefinition:
      'Einstein’s geometric theory of gravitation describing gravity as spacetime curvature, predicting compact regions—black holes—whose event horizons prevent light from escaping.',
    detailedExplanation:
      'General relativity models spacetime as a four-dimensional Lorentzian manifold whose curvature tensor G_μν is determined by the stress-energy tensor T_μν of matter and radiation. Black holes represent exact vacuum solutions (Schwarzschild and Kerr metrics) surrounded by an event horizon. Observations via LIGO/Virgo gravitational waves and Event Horizon Telescope VLBI imaging have directly confirmed black hole mergers and shadow geometries.',
    readingModes: {
      eli10:
        'Massive objects like stars bend the fabric of space and time like a heavy bowling ball on a trampoline. If too much mass squeezes into one tiny spot, it makes a black hole where even light cannot climb back out.',
      beginner:
        'Gravity is curved space-time. When a giant star collapses, it can form a black hole with a boundary called the event horizon—beyond which nothing, not even light, can escape.',
      intermediate:
        'Einstein’s field equations link spacetime geometry to energy-momentum. Rotating black holes are characterized solely by mass M and angular momentum J (no-hair theorem) and emit subtle quantum Hawking radiation.',
      advanced:
        'Null geodesics define causal event horizons, Penrose–Hawking singularity theorems guarantee geodesic incompleteness under energy conditions, and Bekenstein–Hawking entropy S = k_B A / 4ℓ_P² scales with horizon area.',
      university:
        'Linearized gravity yields transverse-traceless quadrupolar gravitational waves h_μν propagating at c; numerical relativity solves ADM/BSSN evolution equations for binary inspirals.',
      researcher:
        'The black hole information paradox, Page curve calculations via quantum extremal surfaces, and high-frequency ringdown spectroscopy test general relativity in the strong-field regime.',
    },
    historicalDevelopment:
      'Albert Einstein published the field equations in November 1915; Karl Schwarzschild found the first exact spherical solution weeks later. Roy Kerr solved the rotating metric in 1963, and Stephen Hawking predicted black hole thermal radiation in 1974.',
    fundamentalPrinciples: [
      'Equivalence principle between inertial acceleration and gravitation',
      'General covariance: physical laws invariant under smooth coordinate diffeomorphisms',
      'Cosmic censorship and event horizon area theorem (Hawking)',
    ],
    importantTheories: [
      {
        name: 'General Relativity',
        status: 'Scientific consensus',
        summary: 'Validated across solar system, binary pulsar, gravitational-wave, and cosmological observations.',
      },
      {
        name: 'Hawking Radiation & Black Hole Thermodynamics',
        status: 'Active hypothesis',
        summary: 'Quantum field theory in curved spacetime predicts thermal evaporation; direct detection remains below observational noise floors.',
      },
    ],
    mathematicalEquations: [
      {
        label: 'Einstein Field Equations',
        formula: 'G_μν + Λg_μν = (8πG / c⁴) T_μν',
        variables: 'G_μν Einstein curvature tensor, Λ cosmological constant, T_μν stress-energy tensor',
        domain: 'Relativistic gravitation',
      },
      {
        label: 'Schwarzschild Radius',
        formula: 'r_s = 2GM / c²',
        variables: 'G gravitational constant, M mass, c speed of light',
        domain: 'Non-rotating black hole horizon',
      },
    ],
    practicalApplications: [
      'Relativistic clock corrections essential for GPS/Galileo satellite navigation',
      'Multi-messenger astrophysics probing neutron star equations of state and cosmic expansion',
    ],
    realWorldExamples: [
      'Without general relativistic gravitational time dilation corrections, GPS navigation errors would accumulate by ~11 km per day.',
    ],
    importantContributors: [
      { name: 'Albert Einstein', era: '1879–1955', contribution: 'Formulated special and general relativity (1905, 1915).' },
      { name: 'Roger Penrose', era: '1931–present', contribution: 'Proved trapped-surface singularity theorems (1965).' },
      { name: 'Katie Bouman & EHT Collaboration', era: '2019', contribution: 'Reconstructed the first horizon-scale image of M87*.' },
    ],
    scientificExperiments: [
      {
        name: 'LIGO GW150914 Detection',
        year: '2015',
        researchers: 'LIGO Scientific & Virgo Collaborations',
        summary: 'Laser interferometers detected picometer-scale spacetime strain from two merging ~30 M_☉ black holes.',
        outcome: 'Directly confirmed gravitational waves and binary black hole coalescence.',
      },
      {
        name: 'Event Horizon Telescope M87* & Sgr A* Imaging',
        year: '2019 / 2022',
        researchers: 'Event Horizon Telescope Collaboration',
        summary: 'Earth-sized 1.3 mm VLBI array resolved emission rings around supermassive black holes.',
        outcome: 'Matched Kerr metric shadow diameters predicted by general relativity.',
      },
    ],
    supportingEvidence: [
      'Gravitational lensing, Mercury perihelion precession, Shapiro time delay, LIGO waveforms, and EHT shadows.',
    ],
    opposingEvidence: [
      'Singularities inside classical black holes signal the breakdown of classical GR where quantum gravity must intervene.',
    ],
    relatedTopics: [
      { id: 'art-quantum-mechanics', title: 'Quantum Mechanics', relationship: 'Information paradox & Hawking radiation' },
      { id: 'art-cosmology-origins', title: 'Cosmology & Cosmic Origins', relationship: 'FLRW metric and ΛCDM expansion' },
    ],
    controversiesAndOpenQuestions: [
      'Resolution of central spacetime singularities and the unitary Page curve in quantum gravity.',
      'Origin of supermassive black holes observed at very high redshifts (z > 10) by JWST.',
    ],
    latestResearch: [
      'Pulsar timing array evidence for a stochastic nanohertz gravitational-wave background (NANOGrav / EPTA).',
    ],
    citations: [
      {
        id: 'cit-bh-1',
        title: 'Observation of Gravitational Waves from a Binary Black Hole Merger',
        authors: 'B. P. Abbott et al. (LIGO/Virgo)',
        year: '2016',
        venue: 'Physical Review Letters 116, 061102',
        doi: '10.1103/PhysRevLett.116.061102',
        url: 'https://doi.org/10.1103/PhysRevLett.116.061102',
        classification: 'Primary research',
      },
    ],
    furtherReading: [
      { title: 'Spacetime and Geometry: An Introduction to General Relativity', author: 'Sean M. Carroll', type: 'University Textbook' },
    ],
    versions: [
      { version: 1, updatedAt: '2026-11-18', editor: 'Astrophysics Editorial Board', summary: 'Added LIGO GW150914 and EHT Sgr A* citations.' },
    ],
    updatedAt: '2026-11-18',
    coverImage: '/src/assets/images/hero_cosmic_observatory_1796284446421.jpg',
  },
  {
    id: 'art-game-theory',
    slug: 'game-theory-and-strategic-equilibrium',
    title: 'Game Theory and Strategic Equilibrium',
    disciplineId: 'disc-mathematics',
    disciplineName: 'Mathematics',
    subdisciplineName: 'Probability, Information & Strategy',
    topicPath: ['Mathematics', 'Probability, Information & Strategy', 'Game theory'],
    epistemicStatus: 'Established framework',
    sourceClassification: 'Academic textbook',
    qualityScore: 95,
    shortDefinition:
      'The mathematical analysis of strategic interaction among rational or evolutionary agents whose payoffs depend mutually on one another’s choices.',
    detailedExplanation:
      'Game theory formalizes conflict, cooperation, bargaining, and mechanism design across economics, computer science, political science, and evolutionary biology. A strategic-form game defines players, strategy spaces, and utility functions. John Nash proved that every finite game admits at least one mixed-strategy Nash equilibrium where no player benefits from unilateral deviation. Extensions include subgame perfection, Bayesian games of incomplete information, and evolutionary stable strategies (ESS).',
    readingModes: {
      eli10:
        'Game theory is like studying chess or rock-paper-scissors with math—figuring out the smartest move when everyone else is also trying to pick their smartest move.',
      beginner:
        'Whenever your best choice depends on what others choose—like pricing in business or passing in traffic—you are in a strategic game. A Nash equilibrium occurs when nobody can do better by changing their move alone.',
      intermediate:
        'Normal-form and extensive-form games distinguish simultaneous from sequential play. The Prisoner’s Dilemma illustrates how individually rational strategies can produce socially suboptimal Pareto outcomes.',
      advanced:
        'Kakutani’s fixed-point theorem guarantees Nash equilibrium existence in mixed strategies; algorithmic game theory studies PPAD-completeness of equilibrium computation and Price of Anarchy bounds.',
      university:
        'Mechanism design ("reverse game theory", Vickrey–Clarke–Groves auctions) designs incentive-compatible rules so truthful reporting is a dominant strategy even under private information.',
      researcher:
        'Current work investigates multi-agent reinforcement learning equilibria, decentralized blockchain consensus incentives, and bounded rationality in behavioral economics.',
    },
    historicalDevelopment:
      'Émile Borel and John von Neumann proved the minimax theorem for zero-sum games (1928); von Neumann and Oskar Morgenstern published Theory of Games and Economic Behavior in 1944; John Nash generalized equilibrium theory in 1950; John Maynard Smith adapted it to evolutionary biology in 1973.',
    fundamentalPrinciples: [
      'Strategic interdependence of payoffs',
      'Best-response correspondences and fixed-point equilibria',
      'Incentive compatibility and credible commitment (subgame perfection)',
    ],
    importantTheories: [
      {
        name: 'Nash Equilibrium',
        status: 'Scientific consensus',
        summary: 'Mathematical fixed point of mutual best responses in finite games.',
      },
      {
        name: 'Behavioral Game Theory',
        status: 'Established framework',
        summary: 'Empirical adjustments accounting for bounded depth of reasoning, fairness norms, and cognitive biases.',
      },
    ],
    mathematicalEquations: [
      {
        label: 'Nash Equilibrium Condition',
        formula: 'u_i(s_i*, s_{-i}*) ≥ u_i(s_i, s_{-i}*)  ∀ s_i ∈ S_i',
        variables: 'u_i utility of player i, s_i* equilibrium strategy, s_{-i}* opponents’ strategies',
        domain: 'Non-cooperative games',
      },
    ],
    practicalApplications: [
      'Radio spectrum auctions and kidney-exchange matching markets',
      'Routing protocols, network congestion pricing, and multi-agent AI coordination',
      'Evolutionary modeling of animal signaling and pathogen virulence',
    ],
    realWorldExamples: [
      'Alvin Roth and Lloyd Shapley’s deferred-acceptance matching algorithms pair medical residents to hospitals and kidney donors to recipients.',
    ],
    importantContributors: [
      { name: 'John von Neumann', era: '1903–1957', contribution: 'Proved minimax theorem and co-founded formal game theory (1928, 1944).' },
      { name: 'John F. Nash Jr.', era: '1928–2015', contribution: 'Proved existence of non-cooperative equilibria in finite games (1950).' },
      { name: 'Elinor Ostrom', era: '1933–2012', contribution: 'Demonstrated institutional governance solutions to commons dilemmas.' },
    ],
    scientificExperiments: [
      {
        name: 'Ultimatum & Public Goods Laboratory Games',
        year: '1982–2000s',
        researchers: 'Werner Güth, Ernst Fehr, Simon Gächter',
        summary: 'Tested cash splitting and altruistic punishment across diverse societies.',
        outcome: 'Revealed systematic deviations from pure self-interest due to reciprocity and fairness norms.',
      },
    ],
    supportingEvidence: [
      'Successful deployment of VCG and combinatorial auctions raising billions in efficient public spectrum allocation.',
    ],
    opposingEvidence: [
      'Classical hyper-rational equilibrium predictions often diverge from observed human play in high-complexity games.',
    ],
    relatedTopics: [
      { id: 'art-evolution-genetics', title: 'Evolution and Molecular Genetics', relationship: 'Evolutionarily stable strategies' },
      { id: 'art-macroeconomics-markets', title: 'Macroeconomics & Monetary Policy', relationship: 'Strategic central bank expectations' },
    ],
    controversiesAndOpenQuestions: [
      'Equilibrium selection in games with multiple incompatible Nash equilibria.',
    ],
    latestResearch: [
      'Equilibrium computation in imperfect-information multi-agent AI environments.',
    ],
    citations: [
      {
        id: 'cit-gt-1',
        title: 'Equilibrium Points in N-Person Games',
        authors: 'J. F. Nash',
        year: '1950',
        venue: 'Proceedings of the National Academy of Sciences 36(1), 48–49',
        doi: '10.1073/pnas.36.1.48',
        url: 'https://doi.org/10.1073/pnas.36.1.48',
        classification: 'Primary research',
      },
    ],
    furtherReading: [
      { title: 'A Course in Game Theory', author: 'Martin J. Osborne & Ariel Rubinstein', type: 'Academic Textbook' },
    ],
    versions: [
      { version: 1, updatedAt: '2026-11-12', editor: 'Mathematics & Economics Board', summary: 'Initial curated release.' },
    ],
    updatedAt: '2026-11-12',
  },
  {
    id: 'art-philosophy-epistemology',
    slug: 'epistemology-and-scientific-method',
    title: 'Epistemology and the Scientific Method',
    disciplineId: 'disc-humanities',
    disciplineName: 'Humanities',
    subdisciplineName: 'Philosophy, Logic & Ethics',
    topicPath: ['Humanities', 'Philosophy, Logic & Ethics', 'Philosophy & Logic'],
    epistemicStatus: 'Philosophical argument',
    sourceClassification: 'Expert-reviewed reference',
    qualityScore: 94,
    shortDefinition:
      'The philosophical study of knowledge, justification, truth, and rational belief, alongside the methodological norms governing empirical hypothesis testing and scientific consensus.',
    detailedExplanation:
      'Epistemology examines the conditions under which beliefs qualify as knowledge, historically framed around justified true belief and challenged by Gettier counterexamples. Philosophy of science translates these questions to empirical inquiry: inductive inference (Hume), falsificationism (Popper), paradigm shifts (Kuhn), and Bayesian confirmation theory. Clear epistemic hygiene requires separating corroborated consensus from speculative hypotheses and unfalsifiable claims.',
    readingModes: {
      eli10:
        'Epistemology asks: how do we actually know what is true, and how can we tell the difference between a lucky guess, an opinion, and solid proof?',
      beginner:
        'Philosophy of knowledge studies evidence and reasoning. Science tests ideas against real-world measurements and keeps revising explanations when better evidence arrives.',
      intermediate:
        'Contrasts foundationalism and coherentism in justification, deductive validity vs. inductive probability, and Karl Popper’s demarcation criterion of empirical falsifiability.',
      advanced:
        'Bayesian epistemology updates credences via P(H|E) = P(E|H)P(H)/P(E), while Lakatosian research programmes distinguish progressive empirical predictions from ad hoc defensive adjustments.',
      university:
        'Addresses underdetermination of theory by evidence (Duhem–Quine thesis), scientific realism vs. constructive empiricism (van Fraassen), and social epistemology of peer review.',
      researcher:
        'Examines formal epistemology of AI-assisted discovery, replication-crisis statistical reforms, and epistemic opacity in deep neural predictors.',
    },
    historicalDevelopment:
      'From Plato’s Theaetetus and Aristotle’s Posterior Analytics through Ibn al-Haytham’s experimental optics (11th century), Francis Bacon’s Novum Organum (1620), David Hume’s problem of induction (1739), to 20th-century debates between logical empiricism, Popper, and Kuhn.',
    fundamentalPrinciples: [
      'Distinction between deductive certainty and inductive/abductive probability',
      'Empirical testability and reproducibility of observations',
      'Proportionality of confidence to independent, converging lines of evidence',
    ],
    importantTheories: [
      {
        name: 'Bayesian Epistemology',
        status: 'Established framework',
        summary: 'Treats rational degrees of belief as probability measures updated coherently upon new evidence.',
      },
      {
        name: 'Popperian Falsificationism',
        status: 'Philosophical argument',
        summary: 'Demarcates empirical science by whether hypotheses risk refutation by observable outcomes.',
      },
    ],
    mathematicalEquations: [
      {
        label: 'Bayes’ Theorem (Confirmation)',
        formula: 'P(H | E) = [P(E | H) · P(H)] / P(E)',
        variables: 'H hypothesis, E observed evidence, P(H) prior credence',
        domain: 'Formal epistemology',
      },
    ],
    practicalApplications: [
      'Randomized controlled clinical trial design and statistical peer review',
      'Evidence hierarchy frameworks in medicine, law, and intelligence analysis',
    ],
    realWorldExamples: [
      'Double-blind placebo-controlled trials eliminate observer expectation bias in pharmacology.',
    ],
    importantContributors: [
      { name: 'Ibn al-Haytham (Alhazen)', era: 'c. 965–1040', contribution: 'Pioneered controlled empirical experimentation and skeptical verification in optics.' },
      { name: 'Karl Popper', era: '1902–1994', contribution: 'Formulated falsificationism as a demarcation criterion for science.' },
      { name: 'Thomas Kuhn', era: '1922–1996', contribution: 'Analyzed normal science and revolutionary paradigm shifts (1962).' },
    ],
    scientificExperiments: [
      {
        name: 'Alhazen’s Camera Obscura & Refraction Trials',
        year: 'c. 1021',
        researchers: 'Ibn al-Haytham',
        summary: 'Used controlled apertures and dark chambers to test rectilinear propagation of light.',
        outcome: 'Refuted classical emission theories of vision through repeatable experiment.',
      },
    ],
    supportingEvidence: [
      'Preregistration and replication protocols substantially reduce false-positive rates in empirical literature.',
    ],
    opposingEvidence: [
      'Philosophical disagreements persist regarding realism about unobservable theoretical entities.',
    ],
    relatedTopics: [
      { id: 'art-neuroscience-consciousness', title: 'Neuroscience & Consciousness', relationship: 'Epistemic limits of first-person introspection' },
      { id: 'art-constitutional-governance', title: 'Constitutional Law & Governance', relationship: 'Standards of proof and civic deliberation' },
    ],
    controversiesAndOpenQuestions: [
      'Resolving the Duhem–Quine holism problem when auxiliary assumptions confound decisive experiments.',
    ],
    latestResearch: [
      'Social epistemology of automated literature synthesis and large-scale preregistered replications.',
    ],
    citations: [
      {
        id: 'cit-ep-1',
        title: 'The Structure of Scientific Revolutions',
        authors: 'T. S. Kuhn',
        year: '1962',
        venue: 'University of Chicago Press',
        classification: 'Expert-reviewed reference',
      },
    ],
    furtherReading: [
      { title: 'Stanford Encyclopedia of Philosophy: Epistemology', author: 'Matthias Steup & Ram Neta', type: 'Open Peer-Reviewed Reference', url: 'https://plato.stanford.edu/entries/epistemology/' },
    ],
    versions: [
      { version: 1, updatedAt: '2026-11-01', editor: 'Humanities & Philosophy Board', summary: 'Initial curated monograph.' },
    ],
    updatedAt: '2026-11-01',
    coverImage: '/src/assets/images/archive_historical_manuscript_1796284448343.jpg',
  },
  {
    id: 'art-macroeconomics-markets',
    slug: 'macroeconomics-and-monetary-policy',
    title: 'Macroeconomics and Monetary Policy',
    disciplineId: 'disc-economics',
    disciplineName: 'Economics, Business and Finance',
    subdisciplineName: 'Economic Theory & Policy',
    topicPath: ['Economics, Business and Finance', 'Economic Theory & Policy', 'Macroeconomics & Monetary Policy'],
    epistemicStatus: 'Disputed / evolving',
    sourceClassification: 'Government or institutional source',
    qualityScore: 93,
    shortDefinition:
      'The study of aggregate economic output, employment, inflation, interest rates, and the central-bank and fiscal policies used to stabilize business cycles and promote long-run growth.',
    detailedExplanation:
      'Macroeconomics aggregates millions of individual choices into national income (GDP), unemployment, and price-level dynamics. Solow–Swan models explain long-run growth via capital accumulation and total factor productivity (TFP), while New Keynesian DSGE frameworks model short-run nominal rigidities and central bank Taylor rules. Policy debates center on inflation targeting, fiscal multipliers, supply-side shocks, and financial stability.',
    readingModes: {
      eli10:
        'Macroeconomics looks at the economy of an entire country—how many jobs exist, why prices rise (inflation), and how central banks adjust interest rates to keep things steady.',
      beginner:
        'Central banks raise interest rates to cool down inflation and lower them to encourage borrowing and hiring during recessions, while governments use taxes and spending.',
      intermediate:
        'In the Solow growth model, sustained per-capita income growth requires technological progress (TFP). In the short run, sticky wages and prices allow monetary policy to influence real output.',
      advanced:
        'New Keynesian Phillips curves relate inflation π_t to expected inflation E_t[π_{t+1}] and output gaps, while zero-lower-bound constraints motivate quantitative easing and forward guidance.',
      university:
        'Heterogeneous Agent New Keynesian (HANK) models incorporate wealth inequality and idiosyncratic income risk, altering aggregate marginal propensities to consume compared to representative-agent models.',
      researcher:
        'Current empirical research studies post-pandemic supply-chain inflation persistence, central bank digital currencies (CBDCs), and AI-driven productivity growth dynamics.',
    },
    historicalDevelopment:
      'Adam Smith (1776) established classical political economy; John Maynard Keynes (1936) founded modern macroeconomics during the Great Depression; Robert Solow (1956) formalized growth accounting; Milton Friedman and Anna Schwartz (1963) emphasized monetary aggregates.',
    fundamentalPrinciples: [
      'National income accounting identity: Y = C + I + G + (X - M)',
      'Long-run productivity growth driven by technological innovation and human capital',
      'Short-run nominal rigidities transmitting monetary policy into real activity',
    ],
    importantTheories: [
      {
        name: 'Solow–Swan Growth Model',
        status: 'Established framework',
        summary: 'Shows capital deepening faces diminishing returns, making total factor productivity the driver of long-run per-capita growth.',
      },
      {
        name: 'New Keynesian Monetary Consensus',
        status: 'Disputed / evolving',
        summary: 'Combines microfounded expectations with price stickiness, though challenged by fiscal-dominance and supply-shock episodes.',
      },
    ],
    mathematicalEquations: [
      {
        label: 'Quantity Equation of Exchange',
        formula: 'M · V = P · Y',
        variables: 'M money supply, V velocity, P price level, Y real output',
        domain: 'Monetary economics',
      },
      {
        label: 'Taylor Monetary Policy Rule',
        formula: 'i_t = r* + π_t + 0.5(π_t - π*) + 0.5(y_t - y*)',
        variables: 'i_t policy rate, π_t inflation, π* target, y_t - y* output gap',
        domain: 'Central banking',
      },
    ],
    practicalApplications: [
      'Central bank inflation targeting and stress-testing systemic commercial banks',
      'Sovereign debt sustainability analysis and countercyclical fiscal stabilizers',
    ],
    realWorldExamples: [
      'Synchronized interest-rate tightening cycles in 2022–2023 brought headline inflation down across OECD economies without generalized banking collapse.',
    ],
    importantContributors: [
      { name: 'John Maynard Keynes', era: '1883–1946', contribution: 'Identified aggregate demand shortfalls and countercyclical fiscal policy (1936).' },
      { name: 'Robert Solow', era: '1924–2023', contribution: 'Quantified technological change as the primary engine of growth (1956).' },
      { name: 'Janet Yellen & Ben Bernanke', era: 'Contemporary', contribution: 'Analyzed labor-market frictions and financial intermediation crises.' },
    ],
    scientificExperiments: [
      {
        name: 'Natural Experiments in Minimum Wage & Fiscal Transfers',
        year: '1994–2022',
        researchers: 'David Card, Alan Krueger & NBER empirical teams',
        summary: 'Used state-border discontinuities and randomized stimulus timing to measure employment and consumption elasticities.',
        outcome: 'Demonstrated that institutional labor monopsony and liquidity constraints shape real-world policy outcomes.',
      },
    ],
    supportingEvidence: [
      'Cross-country central bank panel data linking credible inflation anchors to lower long-run volatility.',
    ],
    opposingEvidence: [
      'Debates continue between Austrian, Post-Keynesian (MMT), and mainstream DSGE economists regarding fiscal deficits and endogenous money.',
    ],
    relatedTopics: [
      { id: 'art-game-theory', title: 'Game Theory & Strategic Equilibrium', relationship: 'Time-inconsistency & central bank credibility' },
      { id: 'art-constitutional-governance', title: 'Constitutional Law & Governance', relationship: 'Institutional central bank independence' },
    ],
    controversiesAndOpenQuestions: [
      'Estimating the natural rate of interest (r*) amid demographic aging and AI capital investment.',
    ],
    latestResearch: [
      'HANK inequality transmission channels and climate-transition macroeconomic modeling.',
    ],
    citations: [
      {
        id: 'cit-ec-1',
        title: 'A Contribution to the Theory of Economic Growth',
        authors: 'R. M. Solow',
        year: '1956',
        venue: 'Quarterly Journal of Economics 70(1), 65–94',
        doi: '10.2307/1884513',
        url: 'https://doi.org/10.2307/1884513',
        classification: 'Primary research',
      },
    ],
    furtherReading: [
      { title: 'Advanced Macroeconomics', author: 'David Romer', type: 'Graduate Textbook' },
    ],
    versions: [
      { version: 1, updatedAt: '2026-11-05', editor: 'Economics Editorial Board', summary: 'Initial curated article.' },
    ],
    updatedAt: '2026-11-05',
  },
  {
    id: 'art-constitutional-governance',
    slug: 'constitutional-law-and-governance',
    title: 'Constitutional Law and Democratic Governance',
    disciplineId: 'disc-law',
    disciplineName: 'Law, Governance and Civilization',
    subdisciplineName: 'Legal Systems & Jurisprudence',
    topicPath: ['Law, Governance and Civilization', 'Legal Systems & Jurisprudence', 'Constitutional law'],
    epistemicStatus: 'Established framework',
    sourceClassification: 'Government or institutional source',
    qualityScore: 94,
    shortDefinition:
      'The body of foundational legal norms structuring state authority, separating institutional powers, protecting fundamental rights, and establishing accountable rule of law.',
    detailedExplanation:
      'Constitutional governance constrains arbitrary political power through higher-order charters, judicial review, federalism or devolution, and electoral accountability. Comparative constitutionalism studies how presidential, parliamentary, and semi-presidential designs balance legislative responsiveness against independent courts and human rights guarantees.',
    readingModes: {
      eli10:
        'A constitution is the highest rulebook for a country—it explains how leaders are chosen, splits power so no single person has total control, and protects everyone’s basic rights.',
      beginner:
        'Constitutional law ensures governments follow written rules and respect civil liberties. Courts check whether new laws obey the constitution.',
      intermediate:
        'Separation of powers divides legislative, executive, and judicial authority; constitutional review empowers courts to invalidate statutes conflicting with entrenched rights.',
      advanced:
        'Explores proportionality analysis in rights adjudication, administrative delegation doctrines, emergency-power constraints, and transnational constitutional dialogue.',
      university:
        'Examines Madisonian checks, Kelsenian centralized constitutional courts, unamendable "eternity clauses" (basic structure doctrine), and democratic backsliding resilience.',
      researcher:
        'Current scholarship analyzes algorithmic governance accountability, digital speech jurisdiction, and supranational human-rights treaty enforcement.',
    },
    historicalDevelopment:
      'Rooted in classical Athenian constitutionalism, Roman republican law, Magna Carta (1215), the 1787 US Constitution, the 1789 French Declaration of the Rights of Man, and the 1948 Universal Declaration of Human Rights.',
    fundamentalPrinciples: [
      'Rule of law: no officeholder stands above statutory and constitutional norms',
      'Separation of powers and independent judicial review',
      'Protection of fundamental civil, political, and procedural rights',
    ],
    importantTheories: [
      {
        name: 'Constitutionalism & Proportionality',
        status: 'Established framework',
        summary: 'Standard judicial framework evaluating whether rights restrictions pursue legitimate aims through necessary, proportionate means.',
      },
    ],
    mathematicalEquations: [],
    practicalApplications: [
      'Drafting national charters, electoral districting standards, and administrative due process',
      'International human-rights treaty compliance and digital platform regulation',
    ],
    realWorldExamples: [
      'India’s Kesavananda Bharati (1973) basic structure doctrine and Germany’s Basic Law eternity clause protect core democratic provisions against majoritarian repeal.',
    ],
    importantContributors: [
      { name: 'Montesquieu', era: '1689–1755', contribution: 'Articulated tripartite separation of powers in The Spirit of the Laws (1748).' },
      { name: 'Hans Kelsen', era: '1881–1973', contribution: 'Designed centralized constitutional courts and hierarchical norm theory.' },
    ],
    scientificExperiments: [],
    supportingEvidence: [
      'Empirical political-economy studies linking independent judiciaries and rule-of-law indices with long-run civic stability and investment.',
    ],
    opposingEvidence: [
      'Ongoing jurisprudential tension between counter-majoritarian judicial review and democratic legislative supremacy.',
    ],
    relatedTopics: [
      { id: 'art-philosophy-epistemology', title: 'Epistemology & Scientific Method', relationship: 'Evidentiary standards in law' },
      { id: 'art-macroeconomics-markets', title: 'Macroeconomics & Monetary Policy', relationship: 'Institutional foundations of markets' },
    ],
    controversiesAndOpenQuestions: [
      'Regulating frontier AI systems, cross-border data sovereignty, and emergency executive decrees.',
    ],
    latestResearch: [
      'Comparative studies of constitutional resilience and automated administrative decision-making.',
    ],
    citations: [
      {
        id: 'cit-law-1',
        title: 'Universal Declaration of Human Rights',
        authors: 'United Nations General Assembly',
        year: '1948',
        venue: 'UN Resolution 217 A',
        url: 'https://www.un.org/en/about-us/universal-declaration-of-human-rights',
        classification: 'Government or institutional source',
      },
    ],
    furtherReading: [
      { title: 'Comparative Constitutional Law', author: 'Tom Ginsburg & Rosalind Dixon', type: 'Academic Reference' },
    ],
    versions: [
      { version: 1, updatedAt: '2026-10-20', editor: 'Law & Governance Board', summary: 'Initial curated release.' },
    ],
    updatedAt: '2026-10-20',
  },
  {
    id: 'art-synthetic-biology',
    slug: 'synthetic-biology-and-crispr',
    title: 'Synthetic Biology and Programmable Genomes',
    disciplineId: 'disc-emerging',
    disciplineName: 'Emerging and Interdisciplinary Knowledge',
    subdisciplineName: 'Complexity, Quantum & Planetary Frontiers',
    topicPath: ['Emerging and Interdisciplinary Knowledge', 'Synthetic biology', 'CRISPR & Genetic Circuits'],
    epistemicStatus: 'Established framework',
    sourceClassification: 'Primary research',
    qualityScore: 95,
    clinicalDisclaimer:
      'Covers foundational biotechnology principles and published trials; not medical or biosafety operational guidance.',
    shortDefinition:
      'An interdisciplinary field applying engineering design principles—standardization, modularity, and computational modeling—to redesign biological pathways and program living cells.',
    detailedExplanation:
      'Synthetic biology combines molecular genetics, metabolic engineering, and control theory to construct genetic logic gates, oscillators, minimal synthetic genomes, and targeted RNA/DNA editors such as CRISPR-Cas9, base editors, and prime editors. It bridges fundamental biology with therapeutic cell engineering, sustainable biomanufacturing, and biosafety governance.',
    readingModes: {
      eli10:
        'Synthetic biology is like coding with DNA instead of computer software—scientists design safe, helpful instructions inside cells so they can make medicines or clean up pollution.',
      beginner:
        'Using tools like CRISPR, researchers can precisely edit DNA letters or insert new genetic circuits into microbes and cells to produce vaccines, biofuels, and therapies.',
      intermediate:
        'Genetic circuits use promoters, repressors, and RNA switches to implement toggle switches and oscillators, while Cas9 endonucleases guided by sgRNA cleave or edit target genomic loci.',
      advanced:
        'Integrates flux balance analysis (FBA), de novo protein design via diffusion models, prime editing without double-strand breaks, and orthogonal genetic codes.',
      university:
        'Analyzes stochastic gene-expression noise via chemical master equations, metabolic burden in chassis organisms, and biocontainment kill-switch architectures.',
      researcher:
        'Focuses on whole-genome synthesis, cell-free biocomputation, somatic CRISPR therapies (e.g., Casgevy for sickle cell disease), and dual-use DNA synthesis screening.',
    },
    historicalDevelopment:
      'Pioneered in 2000 with Elowitz & Leibler’s repressilator and Gardner, Cantor & Collins’ genetic toggle switch; accelerated by JCVI minimal bacterial genome synthesis (2010–2016) and Charpentier & Doudna’s programmable CRISPR-Cas9 breakthrough (2012).',
    fundamentalPrinciples: [
      'Design–Build–Test–Learn (DBTL) iterative engineering cycle',
      'Orthogonal genetic parts and modular regulatory circuits',
      'Programmable nucleic-acid targeting via RNA-guided nucleases',
    ],
    importantTheories: [
      {
        name: 'Modular Biological Circuit Abstraction',
        status: 'Established framework',
        summary: 'Demonstrates that biological parts can implement Boolean logic and feedback control, subject to host context coupling.',
      },
    ],
    mathematicalEquations: [
      {
        label: 'Hill Repression Kinetics',
        formula: 'dx/dt = α / (1 + (y/K)^n) - γx',
        variables: 'x, y protein concentrations, α maximal synthesis, K dissociation threshold, n Hill coefficient, γ decay rate',
        domain: 'Genetic regulatory circuits',
      },
    ],
    practicalApplications: [
      'Approved CRISPR gene therapies for sickle cell disease and beta-thalassemia',
      'mRNA vaccine platforms and microbial synthesis of insulin and artemisinin',
      'Biosensors for pathogen and heavy-metal environmental detection',
    ],
    realWorldExamples: [
      'Exagamglogene autotemcel (Casgevy) became the first CRISPR-based therapy approved by regulators (2023) to treat sickle cell disease.',
    ],
    importantContributors: [
      { name: 'Jennifer Doudna & Emmanuelle Charpentier', era: '2012', contribution: 'Engineered programmable single-guide CRISPR-Cas9 genome editing.' },
      { name: 'Michael Elowitz', era: '2000', contribution: 'Built the synthetic genetic oscillator (repressilator) in E. coli.' },
    ],
    scientificExperiments: [
      {
        name: 'Programmable Dual-RNA-Guided DNA Endonuclease',
        year: '2012',
        researchers: 'Jinek, Chylinski, Fonfara, Hauer, Doudna & Charpentier',
        summary: 'Fused crRNA and tracrRNA into a single guide RNA directing Cas9 cleavage in vitro.',
        outcome: 'Enabled simple RNA-programmable editing at nearly any genomic target bearing a PAM sequence.',
      },
    ],
    supportingEvidence: [
      'Thousands of peer-reviewed CRISPR therapeutic, agricultural, and industrial biomanufacturing validations.',
    ],
    opposingEvidence: [
      'Off-target edits, immunogenicity, and delivery bottlenecks remain key technical challenges.',
    ],
    relatedTopics: [
      { id: 'art-evolution-genetics', title: 'Evolution & Molecular Genetics', relationship: 'Molecular foundations of DNA repair and selection' },
      { id: 'art-machine-learning', title: 'Machine Learning & Deep Learning', relationship: 'AI-driven protein and enzyme design' },
    ],
    controversiesAndOpenQuestions: [
      'Global governance of heritable human germline editing and biosecurity screening of synthetic oligonucleotides.',
    ],
    latestResearch: [
      'AI-designed de novo enzymes and epigenetic editors silencing disease genes without cutting DNA.',
    ],
    citations: [
      {
        id: 'cit-sb-1',
        title: 'A Programmable Dual-RNA–Guided DNA Endonuclease in Adaptive Bacterial Immunity',
        authors: 'M. Jinek, K. Chylinski, I. Fonfara, M. Hauer, J. A. Doudna, E. Charpentier',
        year: '2012',
        venue: 'Science 337(6096), 816–821',
        doi: '10.1126/science.1225829',
        url: 'https://doi.org/10.1126/science.1225829',
        classification: 'Primary research',
      },
    ],
    furtherReading: [
      { title: 'BioBuilder: Synthetic Biology in the Lab', author: 'Natalie Kuldell et al.', type: 'Open Educational Resource' },
    ],
    versions: [
      { version: 1, updatedAt: '2026-11-20', editor: 'Biotech & Emerging Frontiers Board', summary: 'Initial peer-reviewed entry.' },
    ],
    updatedAt: '2026-11-20',
  },
  {
    id: 'art-quantum-computing',
    slug: 'quantum-computing-and-quantum-information',
    title: 'Quantum Computing and Quantum Information',
    disciplineId: 'disc-computer-science',
    disciplineName: 'Computer Science and Technology',
    subdisciplineName: 'Core Computing & Systems',
    topicPath: ['Computer Science and Technology', 'Core Computing & Systems', 'Quantum computing'],
    epistemicStatus: 'Established framework',
    sourceClassification: 'Peer-reviewed research',
    qualityScore: 95,
    shortDefinition:
      'Computation harnessing quantum superposition, interference, and entanglement of qubits to solve structured problems—such as integer factoring and quantum simulation—asymptotically faster than known classical algorithms.',
    detailedExplanation:
      'While classical bits occupy 0 or 1, a qubit state α|0⟩ + β|1⟩ evolves via unitary quantum logic gates. Quantum parallelism alone is insufficient because measurement collapses amplitudes; algorithms like Shor’s (quantum Fourier transform) and Grover’s (amplitude amplification) exploit constructive interference to amplify target solutions. Fault-tolerant scaling requires quantum error correction (surface codes, qLDPC) to overcome decoherence.',
    readingModes: {
      eli10:
        'Normal computers use switches that are off or on. Quantum computers use special quantum bits that blend possibilities together like musical waves, canceling wrong answers and boosting right ones for hard puzzles.',
      beginner:
        'Quantum computers use qubits that can exist in superpositions and become entangled. They are not faster at everything, but excel at simulating molecules, optimization, and breaking certain encryption.',
      intermediate:
        'A register of n qubits spans a 2ⁿ-dimensional Hilbert space. Universal gate sets (e.g., Hadamard, Phase, T, CNOT) approximate any unitary operator; error correction encodes logical qubits across many noisy physical qubits.',
      advanced:
        'BQP complexity class captures problems solvable in polynomial time with bounded error; Shor’s algorithm achieves exponential speedup over the best known classical number field sieve for factoring.',
      university:
        'Covers stabilizer formalism, Gottesman–Knill theorem (showing Clifford circuits are classically simulable), threshold theorems, and Hamiltonian simulation via Trotterization or qubitization.',
      researcher:
        'Active work targets fault-tolerant logical gate demonstrations, neutral-atom reconfigurable arrays, quantum advantage verification benchmarks, and post-quantum lattice cryptography migration.',
    },
    historicalDevelopment:
      'Proposed by Yuri Manin (1980) and Richard Feynman (1982) for simulating quantum physics; formalized by David Deutsch (1985); transformed by Peter Shor’s factoring algorithm (1994) and error-correcting codes (1995–1997).',
    fundamentalPrinciples: [
      'Unitary reversibility of closed quantum circuits',
      'No-cloning theorem prohibiting arbitrary unknown qubit copying',
      'Quantum error correction thresholds enabling fault tolerance',
    ],
    importantTheories: [
      {
        name: 'Fault-Tolerant Quantum Threshold Theorem',
        status: 'Scientific consensus',
        summary: 'Proves arbitrarily long quantum computations are possible if physical gate errors stay below a finite threshold.',
      },
    ],
    mathematicalEquations: [
      {
        label: 'Single-Qubit Superposition & Normalization',
        formula: '|ψ⟩ = α|0⟩ + β|1⟩,   |α|² + |β|² = 1',
        variables: 'α, β ∈ ℂ probability amplitudes',
        domain: 'Qubit kinematics',
      },
    ],
    practicalApplications: [
      'Ab initio quantum chemistry simulation for catalysts and battery electrolytes',
      'Catalyst for post-quantum cryptography standards (NIST ML-KEM / ML-DSA)',
    ],
    realWorldExamples: [
      'NIST standardized lattice-based post-quantum cryptography in 2024 to protect internet infrastructure ahead of fault-tolerant quantum computers.',
    ],
    importantContributors: [
      { name: 'Richard Feynman', era: '1918–1988', contribution: 'Proposed quantum simulators to model quantum physics efficiently (1982).' },
      { name: 'Peter Shor', era: '1959–present', contribution: 'Discovered polynomial-time quantum factoring and the 9-qubit error code (1994–1995).' },
    ],
    scientificExperiments: [
      {
        name: 'Below-Threshold Surface Code Memory',
        year: '2024',
        researchers: 'Google Quantum AI',
        summary: 'Compared distance-3, distance-5, and distance-7 superconducting surface codes.',
        outcome: 'Demonstrated exponential suppression of logical error per cycle as code distance increased.',
      },
    ],
    supportingEvidence: [
      'Experimental gate fidelities exceeding 99.9% in trapped ions and >99% two-qubit gates in superconducting/neutral-atom hardware.',
    ],
    opposingEvidence: [
      'Skeptics highlight engineering challenges of scaling millions of cryogenic or laser-controlled physical qubits.',
    ],
    relatedTopics: [
      { id: 'art-quantum-mechanics', title: 'Quantum Mechanics', relationship: 'Physical substrate of qubits' },
      { id: 'art-information-theory', title: 'Information Theory', relationship: 'Quantum channel capacity and error correction' },
    ],
    controversiesAndOpenQuestions: [
      'Timeline to cryptographically relevant fault-tolerant quantum machines and practical NISQ chemical advantage.',
    ],
    latestResearch: [
      'Quantum LDPC codes reducing physical-to-logical qubit overhead by an order of magnitude.',
    ],
    citations: [
      {
        id: 'cit-qc-1',
        title: 'Polynomial-Time Algorithms for Prime Factorization and Discrete Logarithms on a Quantum Computer',
        authors: 'P. W. Shor',
        year: '1997',
        venue: 'SIAM Journal on Computing 26(5), 1484–1509',
        doi: '10.1137/S0097539795293172',
        url: 'https://doi.org/10.1137/S0097539795293172',
        classification: 'Primary research',
      },
    ],
    furtherReading: [
      { title: 'Quantum Computation and Quantum Information', author: 'Michael A. Nielsen & Isaac L. Chuang', type: 'Academic Textbook' },
    ],
    versions: [
      { version: 1, updatedAt: '2026-11-24', editor: 'Quantum & Computing Board', summary: 'Added 2024 surface-code threshold reference.' },
    ],
    updatedAt: '2026-11-24',
  },
  {
    id: 'art-cosmology-origins',
    slug: 'cosmology-and-cosmic-origins',
    title: 'Cosmology and the Origins of the Universe',
    disciplineId: 'disc-space',
    disciplineName: 'Space and the Universe',
    subdisciplineName: 'Cosmology & High-Energy Phenomena',
    topicPath: ['Space and the Universe', 'Cosmology & High-Energy Phenomena', 'Cosmology'],
    epistemicStatus: 'Scientific consensus',
    sourceClassification: 'Peer-reviewed research',
    qualityScore: 97,
    shortDefinition:
      'The observational and theoretical study of the universe as a whole—its Big Bang expansion, cosmic microwave background, large-scale filament structure, dark matter, and dark energy.',
    detailedExplanation:
      'Modern physical cosmology is anchored by the ΛCDM (Lambda Cold Dark Matter) concordance model derived from the Friedmann–Lemaître–Robertson–Walker metric. Precision measurements of the Cosmic Microwave Background (CMB), Big Bang nucleosynthesis light-element abundances, baryon acoustic oscillations (BAO), and Type Ia supernovae establish an expanding universe ~13.8 billion years old composed of ~5% baryonic matter, ~27% cold dark matter, and ~68% dark energy.',
    readingModes: {
      eli10:
        'About 13.8 billion years ago, our universe began expanding from a super-hot, tiny state. As it stretched and cooled, stars, galaxies, and planets slowly formed from clouds of gas.',
      beginner:
        'Cosmology studies the history and contents of the entire universe. Galaxies are moving apart as space expands, and the faint afterglow of the early universe (the CMB) fills the sky.',
      intermediate:
        'The Friedmann equations link the Hubble expansion rate H(t) to energy density ρ and spatial curvature k. Acoustic peaks in the CMB temperature power spectrum tightly constrain cosmological parameters.',
      advanced:
        'Cosmic inflation posits an early quasi-de Sitter epoch resolving flatness and horizon problems while seeding nearly scale-invariant Gaussian curvature perturbations (n_s ≈ 0.965).',
      university:
        'Boltzmann solvers integrate coupled Einstein–Boltzmann perturbation equations across radiation, matter, and Λ-dominated eras to predict CMB polarization (E/B modes) and matter power spectra P(k).',
      researcher:
        'Active anomalies include the ~5σ Hubble tension between local Cepheid/SNIa H_0 measurements and Planck CMB inferences, alongside DESI hints of dynamical dark energy.',
    },
    historicalDevelopment:
      'Alexander Friedmann (1922) and Georges Lemaître (1927) derived expanding-universe solutions; Edwin Hubble (1929) measured the redshift–distance relation; Arno Penzias and Robert Wilson discovered the CMB in 1964; Riess, Perlmutter, and Schmidt discovered cosmic acceleration in 1998.',
    fundamentalPrinciples: [
      'Cosmological principle: large-scale homogeneity and isotropy',
      'Hot Big Bang thermal history and primordial nucleosynthesis',
      'Gravitational instability growing primordial fluctuations into the cosmic web',
    ],
    importantTheories: [
      {
        name: 'ΛCDM Concordance Model',
        status: 'Scientific consensus',
        summary: 'Successfully fits CMB anisotropy, BAO, lensing, and nucleosynthesis datasets with six base parameters.',
      },
      {
        name: 'Cosmic Inflation',
        status: 'Established framework',
        summary: 'Explains horizon/flatness uniformity and primordial fluctuation spectra; primordial B-mode gravitational waves remain sought.',
      },
    ],
    mathematicalEquations: [
      {
        label: 'First Friedmann Equation',
        formula: 'H² = (ȧ/a)² = (8πG/3)ρ - kc²/a² + Λc²/3',
        variables: 'a(t) scale factor, H Hubble parameter, ρ total energy density, Λ cosmological constant',
        domain: 'Physical cosmology',
      },
    ],
    practicalApplications: [
      'Deep-space astrometric reference frames and multi-wavelength sky surveys',
      'Testing particle dark matter cross-sections beyond terrestrial collider energies',
    ],
    realWorldExamples: [
      'The Planck and JWST space observatories detect ancient photons emitted when the universe was only a few hundred million years old.',
    ],
    importantContributors: [
      { name: 'Georges Lemaître', era: '1894–1966', contribution: 'Proposed the expanding universe and primeval-atom origin (1927–1931).' },
      { name: 'Vera Rubin', era: '1928–2016', contribution: 'Provided decisive galaxy rotation-curve evidence for dark matter (1970s).' },
      { name: 'Saul Perlmutter, Brian Schmidt & Adam Riess', era: '1998', contribution: 'Discovered accelerating cosmic expansion via distant Type Ia supernovae.' },
    ],
    scientificExperiments: [
      {
        name: 'Planck Satellite CMB Full-Sky Survey',
        year: '2009–2013',
        researchers: 'ESA Planck Collaboration',
        summary: 'Mapped temperature and polarization anisotropies of the 2.725 K cosmic microwave background.',
        outcome: 'Constrained universe age to 13.787 ± 0.020 Gyr and flat spatial geometry.',
      },
    ],
    supportingEvidence: [
      'Blackbody spectrum of CMB, primordial D/H and ⁴He ratios, and large-scale galaxy clustering BAO ruler.',
    ],
    opposingEvidence: [
      'Persistent Hubble tension (H_0 ≈ 67.4 vs. 73.0 km/s/Mpc) and lack of direct laboratory dark matter particle detection motivate extensions.',
    ],
    relatedTopics: [
      { id: 'art-black-holes', title: 'General Relativity & Black Holes', relationship: 'Metric foundation of expanding spacetime' },
      { id: 'art-quantum-mechanics', title: 'Quantum Mechanics', relationship: 'Quantum fluctuations during inflation' },
    ],
    controversiesAndOpenQuestions: [
      'Microphysical identity of dark matter and dark energy.',
      'Resolution of the Hubble constant tension.',
    ],
    latestResearch: [
      'DESI Baryon Acoustic Oscillation 3D cosmic maps probing dark energy equation of state w(z).',
    ],
    citations: [
      {
        id: 'cit-cos-1',
        title: 'Planck 2018 results. VI. Cosmological parameters',
        authors: 'Planck Collaboration (N. Aghanim et al.)',
        year: '2020',
        venue: 'Astronomy & Astrophysics 641, A6',
        doi: '10.1051/0004-6361/201833910',
        url: 'https://doi.org/10.1051/0004-6361/201833910',
        classification: 'Primary research',
      },
    ],
    furtherReading: [
      { title: 'Introduction to Cosmology', author: 'Barbara Ryden', type: 'University Textbook' },
    ],
    versions: [
      { version: 1, updatedAt: '2026-11-19', editor: 'Astrophysics & Cosmology Board', summary: 'Verified Planck VI and Hubble tension notes.' },
    ],
    updatedAt: '2026-11-19',
  },
  {
    id: 'art-agi-safety',
    slug: 'artificial-general-intelligence-and-alignment',
    title: 'Artificial General Intelligence and Cognitive Architectures',
    disciplineId: 'disc-emerging',
    disciplineName: 'Emerging and Interdisciplinary Knowledge',
    subdisciplineName: 'Intelligence, Mind & Neurotechnology',
    topicPath: ['Emerging and Interdisciplinary Knowledge', 'Artificial general intelligence', 'Cognitive Architectures'],
    epistemicStatus: 'Active hypothesis',
    sourceClassification: 'Expert-reviewed reference',
    qualityScore: 91,
    shortDefinition:
      'The theoretical and engineering inquiry into artificial systems capable of broad, sample-efficient reasoning, planning, and transfer across arbitrary cognitive domains—alongside ensuring safe alignment with human values.',
    detailedExplanation:
      'Unlike narrow AI systems optimized for fixed tasks, Artificial General Intelligence (AGI) denotes general-purpose cognitive competence across unfamiliar environments. Research spans hybrid neuro-symbolic reasoning, hierarchical reinforcement learning, world models, and alignment methodologies (interpretability, scalable oversight, formal specification). Because no true AGI system currently exists, claims about timelines and emergence remain active hypotheses rather than established consensus.',
    readingModes: {
      eli10:
        'Today’s AI tools are specialists—good at chess or writing—while AGI is the idea of an AI that can learn almost any new thinking task carefully and safely, just as broadly as a human.',
      beginner:
        'AGI is a goal in computer science to build flexible, general-purpose AI systems, paired with AI alignment research to ensure powerful systems stay reliable, truthful, and safe.',
      intermediate:
        'Contrasts pure scale-up of foundation models with explicit memory, symbolic search, causal world models, and verification loops. Alignment tackles specification gaming and distributional robustness.',
      advanced:
        'Draws on Marcus Hutter’s AIXI universal induction (Solomonoff prior + sequential decision theory), active inference, and mechanistic interpretability of internal circuits.',
      university:
        'Evaluates capability benchmarks (ARC-AGI, formal theorem proving), Goodhart’s law in RLHF optimization, and formal multi-agent safety bounds.',
      researcher:
        'Key questions include whether statistical pretraining plus test-time search induces genuine out-of-distribution causal reasoning and how to verify alignment before deployment.',
    },
    historicalDevelopment:
      'Tracing back to Alan Turing’s 1950 "Computing Machinery and Intelligence" and the 1956 Dartmouth Workshop, cognitive architecture research evolved through ACT-R, Soar, Marcus Hutter’s AIXI (2000), and modern foundation-model agent research.',
    fundamentalPrinciples: [
      'Cross-domain generalization and sample-efficient transfer',
      'Distinction between narrow benchmark mastery and robust out-of-distribution reasoning',
      'Technical alignment: outer specification vs. inner learned objectives',
    ],
    importantTheories: [
      {
        name: 'Universal Algorithmic Intelligence (AIXI)',
        status: 'Philosophical argument',
        summary: 'Incomputable mathematical formalization combining Solomonoff induction with Bellman optimality.',
      },
      {
        name: 'Causal World-Model Architectures',
        status: 'Active hypothesis',
        summary: 'Argues autonomous planning requires explicit latent predictive world models beyond surface token statistics.',
      },
    ],
    mathematicalEquations: [
      {
        label: 'Bellman Optimality Principle',
        formula: 'V*(s) = max_a [ R(s,a) + γ ∑_{s′} P(s′|s,a) V*(s′) ]',
        variables: 'V* optimal value function, R reward, γ discount factor, P transition model',
        domain: 'Sequential decision theory',
      },
    ],
    practicalApplications: [
      'Automated formal proof assistants (Lean/Coq) and scientific literature synthesis',
      'Safety red-teaming, interpretability auditing, and deterministic guardrails',
    ],
    realWorldExamples: [
      'Hybrid neural-symbolic systems have recently solved International Mathematical Olympiad geometry and algebra problems at medalist levels.',
    ],
    importantContributors: [
      { name: 'Alan Turing', era: '1912–1954', contribution: 'Defined universal computation and posed operational machine intelligence tests (1936, 1950).' },
      { name: 'Stuart Russell', era: '1962–present', contribution: 'Formalized provably beneficial AI and assistance games.' },
    ],
    scientificExperiments: [
      {
        name: 'ARC-AGI Abstract Reasoning Benchmark',
        year: '2019–present',
        researchers: 'François Chollet',
        summary: 'Evaluates novel visual-spatial rule induction from just 2–3 examples without prior memorization.',
        outcome: 'Revealed steep gaps between memorization-heavy models and test-time program synthesis.',
      },
    ],
    supportingEvidence: [
      'Rapid gains on coding, Olympiad math, and multimodal benchmarks when pairing neural priors with search verification.',
    ],
    opposingEvidence: [
      'Critics argue current autoregressive systems lack grounded sensorimotor semantics and true causal invariance.',
    ],
    relatedTopics: [
      { id: 'art-machine-learning', title: 'Machine Learning & Deep Learning', relationship: 'Computational methods and scaling' },
      { id: 'art-neuroscience-consciousness', title: 'Neuroscience & Consciousness', relationship: 'Distinguishing intelligence from subjective consciousness' },
    ],
    controversiesAndOpenQuestions: [
      'Whether intelligence entails consciousness, and how to govern frontier compute without stifling open science.',
    ],
    latestResearch: [
      'Mechanistic circuit extraction and formal specification verification for agentic tool use.',
    ],
    citations: [
      {
        id: 'cit-agi-1',
        title: 'Computing Machinery and Intelligence',
        authors: 'A. M. Turing',
        year: '1950',
        venue: 'Mind 59(236), 433–460',
        doi: '10.1093/mind/LIX.236.433',
        url: 'https://doi.org/10.1093/mind/LIX.236.433',
        classification: 'Primary research',
      },
    ],
    furtherReading: [
      { title: 'Artificial Intelligence: A Modern Approach', author: 'Stuart Russell & Peter Norvig', type: 'Academic Textbook' },
    ],
    versions: [
      { version: 1, updatedAt: '2026-11-26', editor: 'Interdisciplinary AI Board', summary: 'Clearly labeled speculative AGI claims vs. verified ML benchmarks.' },
    ],
    updatedAt: '2026-11-26',
  },
];

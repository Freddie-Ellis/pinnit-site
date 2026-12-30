/* The project updates, newest first. One entry per post; assets/updates.js draws them on the Updates page and in each
   project page's timeline.
     id       the post's address on the Updates page (updates/index.html#id); never change it once published
     date     YYYY-MM-DD
     project  the project page's file name without .html
     title    the finding or the change, in one line
     image    file in assets/media/updates/, 1600 x 900
     alt      what the picture shows
     caption  what is shown and its scale, for readers who know the field; don't explain colours or the axes
     text     paragraphs, as HTML */
window.PINNIT_UPDATES = [
  {
    id: "foilprint-scarce-v2", date: "2026-12-30", project: "foilprint",
    title: "The smoother prior helps with less data too: 96.48",
    image: "foilprint-scarce-v2.webp",
    alt: "Sorted errors of the 200 test airfoils for versions 1 and 2 of the scarce model. Left, surface pressure: the median falls from 0.81% to 0.57%. Right, wall shear: the median falls from 1.12% to 1.05%.",
    caption: "Official errors on the 200 test airfoils, each curve sorted on its own. Left: surface pressure. Right: wall shear.",
    text: [
      "The smoother physics prior from version 2 of the full model now goes into the scarce model, which trains on 200 airfoils instead of 800. It scores 96.48 on the official FluidsBench test, against 96.00 before.",
      "The gain is in the flow field: the median surface pressure error falls from 0.81% to 0.57%. Drag and lift are almost unchanged.",
      "The prior was the only change. In cross-validation on the training airfoils it improved four of the five folds. The fifth holds a separated airfoil that neither version predicts."
    ]
  },
  {
    id: "foilprint-v2", date: "2026-12-29", project: "foilprint",
    title: "A smoother prior takes foilprint to 98.55",
    image: "foilprint-v2.webp",
    alt: "Left, pressure along the upper surface near the leading edge: the old prior is jagged, while the new prior and the CFD are smooth. Right, sorted surface pressure errors of the 200 test airfoils, lower for version 2 than for version 1.",
    caption: "Left: wall C<sub>p</sub> near the leading edge of one validation airfoil at 4.3°. Right: official surface pressure error, each curve sorted on its own.",
    text: [
      "The panel method behind foilprint gave a jagged pressure along the wall, because it was read very close to the panels' edges. The network had to spend effort cancelling that. Interpolating between panels removes it.",
      "With that and a drag correction that models the log of drag, the full model scores 98.55 on the official FluidsBench test, against 97.92 before. The median surface pressure error falls from 0.50% to 0.27%.",
      "The network is the same size. Both changes were chosen by cross-validation on the training airfoils, where all five folds improved."
    ]
  },
  {
    id: "foilprint-aoa", date: "2026-12-28", project: "foilprint",
    title: "At angles it never saw, foilprint scores 88.33",
    image: "foilprint-aoa.webp",
    alt: "Left, the angles of attack of the training airfoils, from −2.5° to 12.5°, with the test airfoils in two groups outside that range. Right, sorted surface pressure errors of the 196 test airfoils: most are near 1%, and two are at 99% and 159%.",
    caption: "Left: angle of attack, 1° bins. Right: official surface pressure error, sorted.",
    text: [
      "FluidsBench's extrapolation split trains on 804 airfoils between −2.5° and 12.5° and tests on 196 outside that range. foilprint scores 88.33, with a median surface pressure error of 0.95%.",
      "Two airfoils with separated flow cost 4.9 of the 11.7 points lost, because the model predicts attached flow. The best 14 other published entries lose 4.2 to 5.1 points on the same two.",
      "The rest of the gap to the best published score, 90.18, is in the flow field. On the other 194 airfoils the mean velocity error is 0.94%, against 0.40% for that entry."
    ]
  },
  {
    id: "neurolume-attention", date: "2026-12-27", project: "neurolume",
    title: "Attention layers are drawn head by head",
    image: "neurolume-attention.webp",
    alt: "Left, a transformer layer drawn by Neurolume with its attention heads as a stack of grids. Right, the first head's matrix for the letters N, E, U, R, O, L, U, M, E, dark along the diagonal from bottom left to top right.",
    caption: "A small transformer trained to reverse nine letters, reading NEUROLUME. In the last layer each position attends to its mirror image.",
    text: [
      "Versions 0.1.8 and 0.1.9 draw an attention layer as one slab per head. Given real data, clicking the layer shows each head's matrix, and <code>tokens=</code> names its rows and columns.",
      "Models are now traced by recording a real forward pass, so loops and branches on values are followed. Several operations can be named as one step with <code>neurolume.step</code>, without editing the model's code."
    ]
  },
  {
    id: "sporeling-learning", date: "2026-12-26", project: "sporeling",
    title: "Fast learning is favoured where the right answer changes",
    image: "sporeling-learning.webp",
    alt: "Average learning speed over 20 generations in three worlds. It stays near 0.1 where nothing changes, and rises to about 0.5 where the good patch changes every life and about 0.85 where it swaps during a life.",
    caption: "Average learning speed of the population. Three runs and their mean. Grey band: 95% range under random selection.",
    text: [
      "The same 64 spores were bred for 20 generations in three worlds. Learning speed started at 0.10. It ended at 0.35 to 0.62 where the good patch changed every life, and 0.80 to 0.88 where it swapped during a life. Where nothing changed it ended at 0.06 to 0.09, which is within luck.",
      "Most of the rise came within two generations, by selection among the starting spores. The learning rule itself was written by hand."
    ]
  },
  {
    id: "foilprint-scarce", date: "2026-12-24", project: "foilprint",
    title: "A quarter of the training data scores 96.00",
    image: "foilprint-scarce.webp",
    alt: "Sorted errors of the 200 test airfoils for velocity, surface pressure and wall shear. The model trained on 200 airfoils has higher errors than the one trained on 800 throughout.",
    caption: "Official test errors, each curve sorted on its own.",
    text: [
      "Trained on 200 airfoils instead of 800, foilprint scores 96.00 on the official FluidsBench test, against 97.92 with all the data. The loss is in the flow field: the mean wall shear error rises from 0.92% to 2.11%, and surface pressure from 0.64% to 1.11%.",
      "The smaller model also uses a revised drag correction, which takes the suction peak as an input. The full model has not been tested with it, so the two drag scores are not a comparison of data alone."
    ]
  },
  {
    id: "sporeling-body-brain", date: "2026-12-24", project: "sporeling",
    title: "Food is found with the brain, speed comes from the body",
    image: "sporeling-body-brain.webp",
    alt: "Best scores when only the brain, only the body, or both could mutate. For food, brain only matches both; for speed, body only is close to both and brain only is less than half as fast.",
    caption: "The best spore of each breeding run over 16 fresh rounds. One dot per seed.",
    text: [
      "Breeding can now let only brains or only bodies mutate. For finding food, brains alone did as well as both together in each of two seeds. For swimming fast it is the body: alone it reaches 9.9 and 9.5 cells per 100 steps, against 4.6 and 3.8 for brains alone.",
      "Where both evolve, each comes to depend on the other. The best food finder falls from 3.7 patches a round to 0.2 or less if either half goes back to its founder's."
    ]
  },
  {
    id: "foilprint-full", date: "2026-12-23", project: "foilprint",
    title: "The final model scores 97.92 on the official test",
    image: "foilprint-full.webp",
    alt: "Three views of the speed around an airfoil: the CFD, foilprint's prediction, which looks the same, and their difference on a much finer scale, strongest along the surface and in the wake.",
    caption: "Flow speed around a validation airfoil, from a cross-validation model that was not trained on it. The difference (foilprint − CFD) is shown to ±0.0025 U<sub>∞</sub>.",
    text: [
      "The final foilprint model was trained on all 800 airfoils and scored once on the 200 FluidsBench test airfoils. It scores 97.92 overall: 96.33 for the flow field and 99.08 for the forces.",
      "The mean surface pressure error is 0.64%, and R² for drag is 0.985. Five-fold cross-validation had given a mean score of 95.53. Final training took under two hours on one Tesla T4.",
      "On the airfoil shown, the predicted speed differs from the CFD by less than 0.18% of the free stream speed over 95% of the picture. The errors are largest in the wake and close to the surface, about twice those elsewhere, and peak at 3.5% at the trailing edge. The step in the difference there follows the line beyond which the nearest wall point, one of the network's inputs, is the trailing edge itself."
    ]
  },
  {
    id: "foilprint-stall", date: "2026-12-23", project: "foilprint",
    title: "Two separated airfoils cost the weakest fold ten points",
    image: "foilprint-stall.webp",
    alt: "Left, CFD flow speed around a thin airfoil at negative incidence, with a separated region along the whole lower surface. Right, predicted against CFD drag for 160 airfoils: all lie on the line except two, which are predicted far too low.",
    caption: "Left: flow speed around one of the two airfoils. Right: total drag over the fold, each airfoil predicted by a model that was not trained on it.",
    text: [
      "Four of the five validation folds score 97.4 to 97.8. The fifth scores 87.2, and the difference comes from two airfoils out of 160. Without them it scores 98.4.",
      "Both are under 6% thick, at −4.4°. In the CFD the flow separates from the leading edge along much of the lower surface, and drag is 0.046 and 0.035. The model predicts attached flow, with drag of about 0.010. The two fall in the same fold, so the model never sees a separated case like them in training."
    ]
  },
  {
    id: "sporeling-hidden-target", date: "2026-12-23", project: "sporeling",
    title: "The first spores bred to turn never turned",
    image: "sporeling-hidden-target.webp",
    alt: "Turning scores over 40 generations. With a fixed target the scores with the target visible and hidden are both near 0.7. With a target that keeps pace, the visible score climbs to 0.77 and the hidden one stays near zero.",
    caption: "The best spore of each generation, over 12 fresh rounds. A score of 1 is always facing the target, and 0 is ignoring it. One run of each kind.",
    text: [
      "Spores bred to face a target reached 0.76, but scored 0.66 with the target hidden from them. They had learnt to swim backwards, which soon leaves everything in front.",
      "The target now keeps pace with the spore, so that only turning scores. The best spore reaches 0.77, and 0.00 with the target hidden. Every skill is now tested both ways."
    ]
  },
  {
    id: "sporeling-practice", date: "2026-12-23", project: "sporeling",
    title: "Breeding without practice does as well",
    image: "sporeling-practice.webp",
    alt: "Distance swum per unit of energy over 40 generations. Both runs climb from about 110; the run without practice ends near 430 and the run with practice near 380.",
    caption: "The best spore of each generation when breeding for cheap swimming. One run of each kind.",
    text: [
      "Spores had been given practice during life before being scored. Leaving the practice out did no harm: the best cheap swimmer covers 437 cells per unit of energy, against 392 with practice. The fastest swimmers are level, at 10.6 and 10.4 cells per 100 steps.",
      "A breeding run now takes about 13 minutes instead of about an hour. Each figure comes from a single run."
    ]
  },
  {
    id: "sporeling-lineage", date: "2026-12-22", project: "sporeling",
    title: "One ancestor takes over ten worlds",
    image: "sporeling-lineage.webp",
    alt: "Share of births by family in worlds 1 to 11. One family has under 1% of births in world 1, about 82% in world 2 and over 95% from world 3 on.",
    caption: "Share of each world's births by founding ancestor. Each world after the first starts from spores of the one before and new random ones.",
    text: [
      "In a chain of worlds, each seeded from the last, nearly every spore came to descend from one random founder. Its family had under 1% of the births in the first world, 82% in the second, and 97% from the third on.",
      "New random spores were added to every world, and their families did not last. This is one chain of worlds, so another could end with a different founder."
    ]
  },
  {
    id: "sporeling-ingredients", date: "2026-12-22", project: "sporeling",
    title: "Ten new rules, and a harder world",
    image: "sporeling-ingredients.webp",
    alt: "Spores alive at the end as ten rules are added one at a time. All 60 survive with none; the number falls to about 30 after eight rules and is 39 with all ten.",
    caption: "Spores alive after 1,500 decisions, starting from 60, as each rule is added to those above it. Mean of four seeds.",
    text: [
      "Rules now go in as ingredients with a cost and a benefit, not as strategies. Muscle holds energy that can be used quickly and fat holds more for longer, for example, but no gene makes a spore an ambusher.",
      "Ten rules were switched on one after another in a quick test. It shows which rules make the world harsher, not what evolves under them: the spores had evolved without the rules, and most single steps are smaller than the difference between seeds."
    ]
  },
  {
    id: "sporeling-thrift", date: "2026-12-21", project: "sporeling",
    title: "The first evolution favoured thrift over skill",
    image: "sporeling-thrift.webp",
    alt: "Change in population averages over 240,000 steps: fin length down 44%, trunk radius down 31%, connections down 18%, neurons up 7%, food eaten per spore up 23%.",
    caption: "Population averages at step 240,000 relative to step 200. One run.",
    text: [
      "The first population of 150 random spores grew to about 290, starved down to 34, and recovered to 400. Over the run, trunks shrank almost to the smallest size allowed and fins lost nearly half their length.",
      "Each spore ate only slightly more, from 0.44 to 0.54 per 1,000 steps. Spending less appears to have been selected, rather than finding more food."
    ]
  },
  {
    id: "foilprint-nearest-wall", date: "2026-12-15", project: "foilprint",
    title: "Inputs from the nearest wall point beat longer training",
    image: "foilprint-nearest-wall.webp",
    alt: "Errors for three models. Adding wall inputs lowers wall shear, field pressure and surface pressure error below those of the same model trained seven times longer; the longer run keeps the lowest velocity error.",
    caption: "Mean errors over 160 validation airfoils. One training run each.",
    text: [
      "Each point in the flow is now also given six values from the nearest point on the airfoil: the wall normal, curvature, position along the surface, and the panel method's pressure and tangential speed there.",
      "The validation score rises from 93.6 to 95.3 for a few more minutes of training. Training the earlier model about seven times longer reached 94.9. The longer run still has the lowest velocity error, at 0.64% against 0.83%."
    ]
  },
  {
    id: "foilprint-normals", date: "2026-12-15", project: "foilprint",
    title: "The wall normals pointed into the airfoil",
    image: "foilprint-normals.webp",
    alt: "Surface pressure along the chord from CFD and from the panel method prior. Before the fix the prior misses the CFD over most of the chord; after it the two nearly coincide.",
    caption: "Surface pressure on one validation airfoil. The prior is the panel method solution that the network corrects.",
    text: [
      "The normals supplied with AirfRANS point into the airfoil. The panel method prior was therefore being read just inside the surface, where its pressure means nothing: at one stagnation point it gave −1.29 where the CFD has +0.99.",
      "Reversing the normals cuts the prior's own surface pressure error from 169% to 22%. The network's falls from 3.63% to 1.96%, and the validation score rises from 91.0 to 93.1. This is one training run, validated on 160 airfoils."
    ]
  },
  {
    id: "foilprint-drag", date: "2026-12-14", project: "foilprint",
    title: "Correcting drag after the prediction",
    image: "foilprint-drag.webp",
    alt: "Predicted against CFD pressure drag for 160 airfoils. The points are widely scattered before the correction and lie close to the line after it.",
    caption: "Pressure drag of the 160 validation airfoils, before and after the correction.",
    text: [
      "Pressure drag is a small difference between large forces, so small errors in surface pressure spoil it. A Gaussian process now predicts it directly from the airfoil's shape, angle of attack and Reynolds number, and the surface pressure is changed by the least amount that agrees.",
      "R² for pressure drag rises from 0.78 to 0.98, for a median change in surface pressure of about 0.3%. The validation score rises from 87.7 to 91.0."
    ]
  },
  {
    id: "foilprint-physics-loss", date: "2026-12-14", project: "foilprint",
    title: "Physics and force losses did not improve the score",
    image: "foilprint-physics-loss.webp",
    alt: "Validation score and surface pressure error against loss weight for two extra losses. Both lower the score, slightly at 0.01 and by about ten points at 0.1, and both raise the surface pressure error.",
    caption: "Two extra loss terms, each at two weights, against training on data alone. One run each, validated on 160 airfoils.",
    text: [
      "Training on data alone scores 87.7. Penalising the RANS residual lowers it to 87.2 at a weight of 0.01 and 77.8 at 0.1. Penalising the error in pressure force gives 87.4 and 77.1.",
      "Each loss did reduce what it penalised. The momentum residual fell about thirtyfold, and R² for drag rose from 0.75 to 0.95 with the force loss, but the surface pressure error went from 3.6% to 14.0%. Both terms were dropped."
    ]
  },
  {
    id: "foilprint-no-slip", date: "2026-12-11", project: "foilprint",
    title: "Enforcing no slip at the wall fixes the wall shear",
    image: "foilprint-no-slip.webp",
    alt: "Left, the wall factor against wall distance, rising from 0 at the wall to 1 beyond a thousandth of a chord. Right, errors with and without it: wall shear falls from 119% to 7%, and the other three also fall.",
    caption: "The network's velocity correction is multiplied by φ(d), with δ = 5 × 10<sup>−5</sup> chords. Mean errors over 160 validation airfoils, one run each.",
    text: [
      "Wall shear depends on the velocity gradient at the wall, and the first mesh points lie only about 10<sup>−6</sup> chords from it. A small velocity error there becomes a very large shear error: 119% in the first full model.",
      "Scaling the correction by a factor that vanishes at the wall satisfies the no-slip condition exactly. Wall shear error falls to 7.2%, and the validation score rises from 64.1 to 86.9."
    ]
  },
  {
    id: "foilprint-shape", date: "2026-12-11", project: "foilprint",
    title: "Sixteen numbers describe an airfoil",
    image: "foilprint-shape.webp",
    alt: "Six validation airfoils of increasing thickness, each with its outline decoded from 16 numbers lying on the true outline.",
    caption: "Six airfoils from the validation set, between 6% and 19% thick.",
    text: [
      "An autoencoder compresses each airfoil's outline to 16 numbers, and the flow model is conditioned on those. On airfoils it was not trained on, the decoded outline is within 0.00018 chords RMS of the true one.",
      "The numbers also carry aerodynamics. A linear fit to them recovers thickness, inviscid lift at 0° and lift slope with R² of about 0.997. They do not reveal whether a five-digit airfoil has a reflexed camber line, which the outline barely shows."
    ]
  },
  {
    id: "rl-confirmed-taps", date: "2026-12-09", project: "rl-gust-control",
    title: "The built tap layout keeps lift but loses the leading edge flaps",
    image: "rl-confirmed-taps.webp",
    alt: "Two plan views of the wing with its pressure taps. In the November layout the leading edge flaps score 0.84 and 0.81; in the built layout they score 0.00 and 0.01.",
    caption: "Cross-validated R² of each control surface's deflection, estimated from the 48 taps alone. Negative values are shown as 0.",
    text: [
      "Taps had to move to clear the control surfaces and the structure. Scored on the same 153 CFD runs, the built layout estimates lift almost as well as the November one: an error of 0.096 of the spread, against 0.091. Rolling moment is similar, and pitching moment is worse, at 0.31 against 0.25.",
      "The taps no longer show the leading edge flaps' deflection: R² falls from above 0.8 to about zero. The controller sets those deflections, so they are known to it without the taps."
    ]
  },
  {
    id: "rl-actuator-taps", date: "2026-11-25", project: "rl-gust-control",
    title: "Twelve taps chosen to see the control surfaces",
    image: "rl-actuator-taps.webp",
    alt: "Two plan views of the wing with its pressure taps. Moving 12 taps raises the leading edge flaps from 0.19 and 0.31 to 0.84 and 0.81, and the outboard flaps from about 0 to 0.72 and 0.68.",
    caption: "Cross-validated R² of each control surface's deflection, estimated from the 48 taps alone. Negative values are shown as 0.",
    text: [
      "The first layout spread its last 12 taps evenly over the wing, and could barely tell what the flaps were doing. Choosing those 12 for the control surfaces instead raises R² for the leading edge flaps from 0.31 and 0.19 to 0.81 and 0.84, and for the outboard flaps from about zero to 0.68 and 0.72.",
      "The load estimates change little. The inboard flaps are still barely seen."
    ]
  },
  {
    id: "rl-autoencoder", date: "2026-11-25", project: "rl-gust-control",
    title: "The pressure autoencoder overfits 153 CFD runs",
    image: "rl-autoencoder.webp",
    alt: "Squares to scale: 150 for the autoencoder's weights and 60 for the pressure values it is trained on, at 100 per square.",
    caption: "Size of the network against its training data, 122 CFD runs of about 50 taps each. One square is 100.",
    text: [
      "The autoencoder compresses the tap pressures to a few numbers for the controller. It has about 15,000 weights and only about 6,000 pressure values to learn from, and it overfits.",
      "Training now uses weight decay, adds noise of 0.005 in C<sub>p</sub> to the inputs, and is judged by five-fold cross-validation over all 153 runs. The plan is to train it further on wind tunnel data."
    ]
  },
  {
    id: "rl-vortex-taps", date: "2026-11-25", project: "rl-gust-control",
    title: "Greedy tap selection missed the leading edge vortices",
    image: "rl-vortex-taps.webp",
    alt: "Plan view of the wing with its pressure at 20 degrees and 48 taps: 20 along the suction bands of the two leading edge vortices, 16 chosen greedily further aft and 12 spread evenly.",
    caption: "Upper surface pressure and the 48 taps, by the rule that placed them. CFD by Isaac Emery.",
    text: [
      "Taps were first chosen greedily, each one the best addition for estimating the loads. The choices did not follow the leading edge vortices, which provide much of the lift at high angle of attack.",
      "The layout is now a hybrid: 20 taps along the vortices, 16 chosen greedily, and 12 spread evenly. With the first 36, the cross-validated error in lift is 0.093 of its spread. The even taps leave it about the same, at 0.097."
    ]
  },
  {
    id: "rl-vortex", date: "2026-11-13", project: "rl-gust-control",
    title: "A finer mesh around the vortex recovers lift at 20°",
    image: "rl-vortex.webp",
    alt: "The delta wing at 20 degrees with four slices of flow speed across it. A slow core grows along each leading edge, with fast flow around it.",
    caption: "Flow speed on four planes across the wing, α = 20°. CFD by Isaac Emery.",
    text: [
      "At 20° angle of attack the lift comes largely from the vortices that roll up over the leading edges. On the earlier mesh these were poorly resolved, and the lift coefficient was 0.82. With the mesh refined around the vortex it is 0.90 to 0.93.",
      "The refined mesh uses 3 mm cells within 60 mm of the skin and 6 mm cells within 100 mm, about 4.6 million cells in all. The mesh study is Isaac Emery's work."
    ]
  },
  {
    id: "neurolume-first-release", date: "2026-10-30", project: "neurolume",
    title: "First release on PyPI",
    image: "neurolume-first.webp",
    alt: "Neurolume's drawing of a small convolutional network reading a handwritten 6, with the feature maps of each layer shown as stacks of images.",
    caption: "Version 0.1.0 drawing a small convolutional network trained on handwritten digits. The images are the layers' real outputs for this 6.",
    text: [
      "Neurolume 0.1.0 is on PyPI: <code>pip install neurolume</code>. One call, <code>neurolume.show(model, sample)</code>, opens an interactive diagram of a PyTorch or Keras 3 model in the browser.",
      "The first version draws the feature maps of convolutional networks, systems of several networks, and training as it runs. A diagram can be exported as a single HTML file."
    ]
  },
  {
    id: "rl-controller", date: "2026-10-11", project: "rl-gust-control",
    title: "The critic sees the loads, the controller sees only pressures",
    image: "rl-controller.webp",
    alt: "Diagram of the training loop. On the tunnel laptop the actor reads pressure taps and commands 12 surfaces. The learner trains twin critics from a replay buffer and sends updated weights back.",
    caption: "The planned training loop.",
    text: [
      "The controller will fly on pressure taps alone. During training the critic also sees measurements the controller does not, such as the loads, so it judges actions better without the controller relying on them. A short history of readings replaces a recurrent network.",
      "The algorithm is now soft actor–critic instead of PPO. The controller runs on the tunnel laptop with weights that are seconds to minutes old, and an off-policy method can learn from that data directly."
    ]
  },
  {
    id: "tl-pinns-complete", date: "2025-04-29", project: "tl-pinns",
    title: "Project complete: four snapshots recover the wake",
    image: "tlpinns-four.webp",
    alt: "The cross-stream velocity behind a cylinder from the simulation and from the fine tuned network, which look alike, and their difference on a finer scale, strongest just behind the cylinder.",
    caption: "Cross-stream velocity v/U<sub>∞</sub> at t = 0, flow from bottom to top, with the 75 points sampled in each snapshot. The fields are shown to ±0.57 and the difference to ±0.04.",
    text: [
      "A network trained at Re = 100 was fine tuned at Re = 150 on four snapshots of 75 points each. About seven snapshots would be needed to meet the Nyquist rate. At t = 0 the error is 3.38% in the streamwise velocity and 3.33% in the cross-stream velocity.",
      "The difference is largest just behind the cylinder, at the bottom of the picture, where it reaches 0.05 against a peak velocity of 0.57. Between snapshots the errors are larger.",
      "The equation's coefficients were often not recovered, even where the velocity was accurate. An accurate field is therefore not evidence that the physics has been identified."
    ]
  },
  {
    id: "tl-pinns-five-snapshots", date: "2025-03-16", project: "tl-pinns",
    title: "Fine tuning works below the Nyquist rate",
    image: "tlpinns-five.webp",
    alt: "Cross-stream velocity at one point over 20 time units. The fine tuned network follows the simulation through three cycles, having been trained at only five times.",
    caption: "Cross-stream velocity two diameters behind the cylinder.",
    text: [
      "Fine tuned on five snapshots of the wake at Re = 150, fewer than the Nyquist rate requires, a network trained at Re = 100 still follows the vortex shedding. The Re = 100 model supplies the pattern that the samples leave out.",
      "At t = 0 the errors are 2.47% and 2.63% in the two velocity components. Between snapshots they are larger."
    ]
  },
  {
    id: "tl-pinns-first-transfer", date: "2025-01-29", project: "tl-pinns",
    title: "First transfer from Re = 100 to Re = 150",
    image: "tlpinns-first.webp",
    alt: "Cross-stream velocity at one point over 20 time units. After 1,000 iterations the fine tuned network follows the vortex shedding closely, while the network trained from scratch is flat at zero.",
    caption: "Cross-stream velocity two diameters behind the cylinder at Re = 150, after 1,000 training iterations.",
    text: [
      "A network trained at Re = 100 was fine tuned at Re = 150 on ten snapshots, with its first two layers frozen. After 1,000 iterations the cross-stream velocity error at t = 0 is 22%, against 99% for a network trained from scratch for as long.",
      "Ten times more iterations from scratch only bring that error to 70%."
    ]
  }
];

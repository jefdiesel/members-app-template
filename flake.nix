{
  description = "A members-only Logos Basecamp app: asks the person's wallet for a private proof that they hold a Logos Pioneers NFT";

  nixConfig = {
    extra-substituters = [ "https://cache.nix.logos.co/public" ];
    extra-trusted-public-keys = [ "public:l4HrXgL4nw246+LBh2SOJyhz64BoGegOYLheT/iIAPU=" ];
  };

  inputs = {
    # The same builder revision the Logos Pioneers app builds with.
    logos-module-builder.url = "github:logos-co/logos-module-builder/de169fd45d7bdf6e28ce1f151b4c34880523ace9";
    # No wallet input: logos_pioneers_core and names are optional dependencies, described by
    # the .lidl files in lidl/ (metadata.json "dependency_overrides"), so nothing of theirs is
    # built or bundled here.
  };

  outputs = inputs@{ logos-module-builder, ... }:
    logos-module-builder.lib.mkLogosQmlModule {
      src = ./.;
      configFile = ./metadata.json;
      flakeInputs = inputs;
    };
}

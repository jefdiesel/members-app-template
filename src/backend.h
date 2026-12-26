#pragma once

#include "rep_backend_source.h"
#include "logos_ui_plugin_context.h"

#include <QJsonObject>
#include <QNetworkAccessManager>

/// This app's backend (see backend.rep): chain reads for the members gate's proof check, a
/// secure random nonce, and a small store of saved text. It holds no key, calls no module and
/// talks to one address only.
///
/// The class name is this app's name in PascalCase plus "Backend"; rename.sh changes it.
class MyClubUiBackend : public MyClubUiSimpleSource,
                        public LogosUiPluginContext
{
public:
    QString rpc(QString method, QString paramsJson) override;
    QString nonce() override;
    QString keep(QString key, QString value) override;
    QString recall(QString key) override;

private:
    QString storePath() const;
    QJsonObject readStore() const;
    QNetworkAccessManager* m_net = nullptr;
};

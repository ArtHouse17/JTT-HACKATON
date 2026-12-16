package ru.krug.db;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

public record Sql(Connection connection) {
    public <T> Optional<T> one(String query, Row<T> row, Object... params) throws SQLException {
        try (var statement = connection.prepareStatement(query)) {
            bind(statement, params);
            try (var rows = statement.executeQuery()) {
                return rows.next() ? Optional.of(row.map(rows)) : Optional.empty();
            }
        }
    }

    public <T> List<T> list(String query, Row<T> row, Object... params) throws SQLException {
        try (var statement = connection.prepareStatement(query)) {
            bind(statement, params);
            try (var rows = statement.executeQuery()) {
                List<T> result = new ArrayList<>();
                while (rows.next()) {
                    result.add(row.map(rows));
                }
                return result;
            }
        }
    }

    public int update(String query, Object... params) throws SQLException {
        try (var statement = connection.prepareStatement(query)) {
            bind(statement, params);
            return statement.executeUpdate();
        }
    }

    private static void bind(PreparedStatement statement, Object[] params) throws SQLException {
        for (int i = 0; i < params.length; i++) {
            statement.setObject(i + 1, params[i]);
        }
    }

    @FunctionalInterface
    public interface Row<T> {
        T map(ResultSet row) throws SQLException;
    }
}
